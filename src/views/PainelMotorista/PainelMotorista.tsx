import { Box, Button, Flex, Text } from '@nexpy/design-system'
import { type ReactNode, useCallback, useEffect, useState } from 'react'

import SinoAlertas from '@/components/sinoAlertas/SinoAlertas'
import { sentidoVisual } from '@/components/sentidoTag/SentidoTag'
import { type Usuario, getUsuario, ultimoValor } from '@/services/api'
import {
  type Atendimento,
  type Convocacao,
  type Passageiro,
  type Resumo,
  type StatusTrecho,
  listarAtendimentos,
  listarConvocacoesPendentes,
  listarPassageiros,
  obterResumo,
  desfazerEmbarque,
  registrarEmbarque,
  responderConvocacao,
} from '@/services/motoristaService'
import { diaLocal } from '@/services/viagensService'

const timeZone = 'America/Sao_Paulo'
const ATUALIZAR_MS = 60_000
const nomeTurno = { MANHA: 'Manhã', TARDE: 'Tarde', NOITE: 'Noite' }

const statusVisual: Record<StatusTrecho, { label: string; cor: string; fundo: string }> = {
  ABERTO: { label: 'Confirmações abertas', cor: '#059669', fundo: '#ECFDF5' },
  FECHADO: { label: 'Confirmações encerradas', cor: '#B45309', fundo: '#FFFBEB' },
  EM_ANDAMENTO: { label: 'Em andamento', cor: '#2F5FD8', fundo: '#F0F6FF' },
  CONCLUIDO: { label: 'Concluída', cor: '#64748B', fundo: '#F1F5F9' },
  CANCELADO: { label: 'Cancelada', cor: '#DC2626', fundo: '#FEF2F2' },
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit' })

const formatarDia = (dia: string, opcoes: Intl.DateTimeFormatOptions) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', ...opcoes }).replace('.', '')

const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1)

const diaRelativo = (dia: string, hoje: string) => {
  if (dia === hoje) return 'Hoje'
  const amanha = new Date(`${hoje}T12:00:00Z`)
  amanha.setUTCDate(amanha.getUTCDate() + 1)
  if (dia === amanha.toISOString().slice(0, 10)) return 'Amanhã'
  return `${maiuscula(formatarDia(dia, { weekday: 'short' }))}, ${formatarDia(dia, { day: 'numeric', month: 'short' })}`
}

// "em 1 h 20 min" para saídas nas próximas 24 h.
const faltaPara = (iso: string, agora: number) => {
  const minutos = Math.round((new Date(iso).getTime() - agora) / 60000)
  if (minutos <= 0 || minutos > 24 * 60) return null
  const horas = Math.floor(minutos / 60)
  return `sai em ${[horas && `${horas} h`, minutos % 60 && `${minutos % 60} min`].filter(Boolean).join(' ')}`
}

const encerrada = (trecho: Atendimento) => trecho.status === 'CONCLUIDO' || trecho.status === 'CANCELADO'

const Secao = ({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) => (
  <Flex direction='column' gap='1.4rem' bg='systemWhite' borderRadius='1.6rem' p='1.8rem' boxShadow='0 2px 10px rgba(21, 28, 42, 0.08)'>
    <Flex justifyContent='space-between' alignItems='center' gap='1rem'>
      <Text fontSize='1.6rem' fontWeight='bold' color='prussianBlue'>
        {titulo}
      </Text>
      {extra}
    </Flex>
    {children}
  </Flex>
)

const Indicador = ({ valor, rotulo, cor = '#132A4D' }: { valor: ReactNode; rotulo: string; cor?: string }) => (
  <Flex direction='column' flex={1} minWidth='9rem' bg='grey200' borderRadius='1.2rem' p='1.2rem' gap='0.2rem'>
    <Text fontSize='2.4rem' fontWeight='bold' style={{ color: cor }}>
      {valor}
    </Text>
    <Text color='blueSlate' fontSize='1.2rem'>
      {rotulo}
    </Text>
  </Flex>
)

const Etiqueta = ({ texto, cor, fundo }: { texto: string; cor: string; fundo: string }) => (
  <span style={{ background: fundo, borderRadius: '1rem', color: cor, fontSize: '1.2rem', fontWeight: 700, padding: '0.3rem 0.8rem', whiteSpace: 'nowrap' }}>
    {texto}
  </span>
)

const PainelMotorista = () => {
  const [nome, setNome] = useState('')
  const [atendimentos, setAtendimentos] = useState<Atendimento[] | null>(null)
  const [resumos, setResumos] = useState<Record<string, Resumo>>({})
  const [passageiros, setPassageiros] = useState<Passageiro[] | null>(null)
  const [convocacoes, setConvocacoes] = useState<Convocacao[]>([])
  const [selecionado, setSelecionado] = useState<string>()
  const [atualizadoEm, setAtualizadoEm] = useState<number>()
  const [agora, setAgora] = useState(() => Date.now())
  const [erro, setErro] = useState('')
  const [respondendo, setRespondendo] = useState<string>()
  const [paradaAberta, setParadaAberta] = useState<string>()
  const [registrando, setRegistrando] = useState<string>()
  // Leitura de QR simulada para apresentação: a câmera é falsa, o embarque registrado é real.
  const [leituraQr, setLeituraQr] = useState<{ nome?: string }>()
  const hoje = diaLocal(new Date(agora))

  const carregarResumo = useCallback(async (trechoId: string) => {
    const [resumo, lista] = await Promise.all([obterResumo(trechoId), listarPassageiros(trechoId)])
    setResumos(atual => ({ ...atual, [trechoId]: resumo }))
    setPassageiros(lista)
  }, [])

  const carregar = useCallback(async () => {
    try {
      const [lista, pendentes] = await Promise.all([listarAtendimentos(), listarConvocacoesPendentes().catch(() => [])])
      setErro('')
      setAtendimentos(lista)
      setConvocacoes(pendentes)
      // Os totais de hoje vêm do resumo de cada viagem do dia (poucas por motorista).
      const doDia = lista.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) === diaLocal(new Date()))
      const deHoje = await Promise.all(doDia.map(trecho => obterResumo(trecho.id).catch(() => null)))
      setResumos(atual => ({ ...atual, ...Object.fromEntries(deHoje.filter(r => r !== null).map(r => [r.trechoId, r])) }))
      // Começa pela próxima viagem de hoje em diante; o histórico só abre quando o motorista toca nele.
      const futuras = lista.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) >= diaLocal(new Date()))
      setSelecionado(atual => atual ?? (futuras.find(trecho => !encerrada(trecho)) ?? futuras[0])?.id)
      setAtualizadoEm(Date.now())
    } catch (error) {
      setErro((error as Error).message)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => {
      const usuario = ultimoValor<Usuario>('usuario')
      if (usuario) setNome(atual => atual || usuario.nome.split(' ')[0])
    })
    getUsuario().then(usuario => setNome(usuario.nome.split(' ')[0])).catch(() => undefined)
    void Promise.resolve().then(carregar)
    const intervalo = setInterval(() => {
      setAgora(Date.now())
      void carregar()
    }, ATUALIZAR_MS)
    return () => clearInterval(intervalo)
  }, [carregar])

  useEffect(() => {
    if (!selecionado) return
    Promise.resolve(selecionado).then(carregarResumo).catch(error => setErro(error.message))
    const intervalo = setInterval(() => carregarResumo(selecionado).catch(() => undefined), ATUALIZAR_MS)
    return () => clearInterval(intervalo)
  }, [selecionado, carregarResumo])

  const responder = async (id: string, aceitar: boolean) => {
    setRespondendo(id)
    try {
      await responderConvocacao(id, aceitar)
      setConvocacoes(lista => lista.filter(convocacao => convocacao.id !== id))
      void carregar()
    } catch (error) {
      setErro((error as Error).message)
    } finally {
      setRespondendo(undefined)
    }
  }

  const todas = atendimentos ?? []
  // A lista de cima é de hoje em diante; as anteriores ficam no histórico, da mais recente para a mais antiga.
  const lista = todas.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) >= hoje)
  const anteriores = todas.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) < hoje).reverse()
  const deHoje = lista.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) === hoje)
  const proximos = lista.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) > hoje)
  const trecho = todas.find(item => item.id === selecionado)
  const doHistorico = Boolean(trecho && anteriores.includes(trecho))
  // Fecha a viagem do histórico e volta para a próxima viagem (ou nenhuma).
  const fecharHistorico = () => {
    setPassageiros(null)
    setSelecionado((lista.find(item => !encerrada(item)) ?? lista[0])?.id)
  }
  const resumo = selecionado ? resumos[selecionado] : undefined
  const confirmadosHoje = deHoje.reduce((soma, item) => soma + (resumos[item.id]?.totais.confirmados ?? 0), 0)
  const proximaSaida = deHoje.find(item => !encerrada(item) && new Date(item.saidaPrevistaEm).getTime() > agora)
  const paradaPorId = new Map((resumo?.paradas ?? []).map(parada => [parada.id, parada]))
  const emAndamento = trecho?.status === 'EM_ANDAMENTO'
  const ocupacao = resumo && resumo.capacidade > 0 ? Math.min((resumo.totais.confirmados / resumo.capacidade) * 100, 100) : 0
  const comMovimento = (resumo?.paradas ?? []).filter(parada => !parada.semMovimentacao).length
  const porNome = (a: Passageiro, b: Passageiro) => a.estudante.usuario.nome.localeCompare(b.estudante.usuario.nome)
  // Concluída sem nenhum embarque registrado: ninguém marcou, então não dá para dizer quem faltou (o back também não lança falta).
  const mostrarEmbarque = emAndamento || (trecho?.status === 'CONCLUIDO' && (resumo?.totais.embarcados ?? 0) > 0)

  const desembarcar = async (passageiro: Passageiro) => {
    if (!selecionado || !window.confirm(`Desfazer o embarque de ${passageiro.estudante.usuario.nome}?`)) return
    setRegistrando(passageiro.id)
    try {
      await desfazerEmbarque(passageiro.embarques[0].id)
      await carregarResumo(selecionado)
    } catch (error) {
      setErro((error as Error).message)
    } finally {
      setRegistrando(undefined)
    }
  }

  const embarcar = async (passageiro: Passageiro) => {
    if (!selecionado) return
    setRegistrando(passageiro.id)
    try {
      await registrarEmbarque(selecionado, passageiro.id)
      await carregarResumo(selecionado)
      return true
    } catch (error) {
      setErro((error as Error).message)
      return false
    } finally {
      setRegistrando(undefined)
    }
  }

  // Simulação: "lê" o QR do próximo aluno da parada que ainda não embarcou.
  const lerQr = async (lista: Passageiro[]) => {
    const alvo = [...lista].sort(porNome).find(p => p.embarques.length === 0)
    if (!alvo) return
    setLeituraQr({})
    await new Promise(resolve => setTimeout(resolve, 2000))
    if (!(await embarcar(alvo))) return setLeituraQr(undefined)
    setLeituraQr({ nome: alvo.estudante.usuario.nome })
    setTimeout(() => setLeituraQr(undefined), 1500)
  }
  const diasSeguintes = [...new Set(proximos.map(item => diaLocal(new Date(item.saidaPrevistaEm))))].slice(0, 7)

  return (
    <Flex direction='column' bg='grey200' minHeight='100vh' pb='12rem'>
      {leituraQr && (
        <Flex
          role='status'
          direction='column'
          alignItems='center'
          justifyContent='center'
          gap='2rem'
          style={{ background: 'rgba(0, 0, 0, 0.88)', inset: 0, position: 'fixed', zIndex: 50 }}
        >
          <style>{'@keyframes varrerQr { from { top: 0 } to { top: calc(100% - 3px) } }'}</style>
          <div style={{ border: `3px solid ${leituraQr.nome ? '#10B981' : '#FFFFFF'}`, borderRadius: '1.6rem', height: '22rem', position: 'relative', width: '22rem' }}>
            {leituraQr.nome ? (
              <span style={{ color: '#10B981', fontSize: '8rem', left: '50%', position: 'absolute', top: '50%', transform: 'translate(-50%, -50%)' }}>✓</span>
            ) : (
              <span style={{ animation: 'varrerQr 1s ease-in-out infinite alternate', background: '#2F5FD8', boxShadow: '0 0 12px #2F5FD8',
                height: '3px', left: '1rem', position: 'absolute', right: '1rem' }} />
            )}
          </div>
          <Text color='systemWhite' fontSize='1.8rem' fontWeight='bold' textAlign='center'>
            {leituraQr.nome ? `${leituraQr.nome} embarcou` : 'Aponte a câmera para o QR do aluno...'}
          </Text>
        </Flex>
      )}
      <Flex direction='column' bg='prussianBlue' p='4.5rem 2.4rem 7rem' gap='1rem'>
        <Flex justifyContent='space-between' alignItems='center'>
          <Text fontSize='1.3rem' color='paleSlate'>
            {maiuscula(formatarDia(hoje, { weekday: 'long', day: 'numeric', month: 'long' }))}
          </Text>
          <SinoAlertas />
        </Flex>
        <Text fontSize='3rem' color='systemWhite' fontWeight='bold'>
          {nome ? `Olá, ${nome}!` : 'Olá!'}
        </Text>
        <Text fontSize='1.4rem' color='paleSlate'>
          {atendimentos === null
            ? 'Carregando sua escala...'
            : deHoje.length === 0
              ? 'Você não tem viagens hoje.'
              : `Hoje: ${deHoje.length} ${deHoje.length === 1 ? 'viagem' : 'viagens'} · ${confirmadosHoje} ${confirmadosHoje === 1 ? 'passageiro confirmado' : 'passageiros confirmados'}${proximaSaida ? ` · próxima saída ${hora(proximaSaida.saidaPrevistaEm)}` : ''}`}
        </Text>
      </Flex>

      <Flex direction='column' gap='1.6rem' p='0 1.6rem' mt='-5rem' position='relative' zIndex={1}>
        {erro && (
          <Flex bg='systemWhite' borderRadius='1.6rem' p='1.6rem' role='alert'>
            <Text color='systemDanger'>{erro}</Text>
          </Flex>
        )}

        {convocacoes.map(convocacao => {
          const alvo = lista.find(item => item.id === convocacao.trechoId)
          return (
            <Flex key={convocacao.id} direction='column' gap='1rem' bg='#FFFBEB' borderRadius='1.6rem' p='1.6rem' style={{ border: '1px solid #FCD34D' }}>
              <Text fontWeight='bold' color='prussianBlue'>
                Você foi convocado para uma van extra
              </Text>
              <Text color='blueSlate' fontSize='1.3rem'>
                {alvo ? `${diaRelativo(diaLocal(new Date(alvo.saidaPrevistaEm)), hoje)}, ${hora(alvo.saidaPrevistaEm)} · Rota ${alvo.viagem.nomeRota} · ` : ''}
                Responda até {hora(convocacao.responderAte)}.
              </Text>
              <Flex gap='1rem'>
                <Button
                  onClick={() => responder(convocacao.id, true)}
                  disabled={respondendo === convocacao.id}
                  size='auto' flex={1} bg='royalAzure' color='systemWhite' borderRadius='1.2rem' p='1rem' textTransform='none' fontWeight='bold'
                >
                  Aceitar
                </Button>
                <Button
                  onClick={() => responder(convocacao.id, false)}
                  disabled={respondendo === convocacao.id}
                  size='auto' flex={1} bg='systemWhite' color='systemDanger' borderRadius='1.2rem' p='1rem' textTransform='none' fontWeight='bold'
                  style={{ border: '1px solid #FCA5A5' }}
                >
                  Recusar
                </Button>
              </Flex>
            </Flex>
          )
        })}

        <Secao
          titulo='Suas viagens'
          extra={
            <button
              type='button'
              onClick={() => { setAgora(Date.now()); void carregar(); if (selecionado) void carregarResumo(selecionado) }}
              style={{ background: 'transparent', border: 'none', color: '#2F5FD8', cursor: 'pointer', fontSize: '1.3rem', fontWeight: 700, padding: 0 }}
            >
              {atualizadoEm ? `Atualizado ${hora(new Date(atualizadoEm).toISOString())} · atualizar` : 'Atualizar'}
            </button>
          }
        >
          {atendimentos !== null && lista.length === 0 && (
            <Text color='blueSlate' fontSize='1.4rem'>
              Nenhuma viagem na sua escala. Quando a operação alocar você, ela aparece aqui.
            </Text>
          )}
          <Flex gap='1rem' style={{ overflowX: 'auto', paddingBottom: '0.4rem' }}>
            {lista.slice(0, 12).map(item => {
              const ativo = item.id === selecionado
              const direcao = sentidoVisual[item.sentido]
              const confirmados = resumos[item.id]?.totais.confirmados
              return (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => {
                    if (item.id === selecionado) return
                    setPassageiros(null)
                    setSelecionado(item.id)
                  }}
                  aria-pressed={ativo}
                  style={{
                    background: ativo ? '#F0F6FF' : '#FFFFFF',
                    border: `2px solid ${ativo ? '#2F5FD8' : '#E2E8F0'}`,
                    borderRadius: '1.2rem',
                    cursor: 'pointer',
                    flexShrink: 0,
                    opacity: encerrada(item) ? 0.6 : 1,
                    padding: '1rem 1.2rem',
                    textAlign: 'left',
                    width: '13rem',
                  }}
                >
                  <div style={{ color: '#64748B', fontSize: '1.1rem', fontWeight: 700 }}>
                    {diaRelativo(diaLocal(new Date(item.saidaPrevistaEm)), hoje)}
                  </div>
                  <div style={{ color: '#132A4D', fontSize: '2rem', fontWeight: 700 }}>{hora(item.saidaPrevistaEm)}</div>
                  <div style={{ color: direcao.cor, fontSize: '1.2rem', fontWeight: 700 }}>
                    {direcao.label} · {item.viagem.nomeRota}
                  </div>
                  <div style={{ color: '#64748B', fontSize: '1.1rem', marginTop: '0.4rem' }}>
                    {item.status === 'CANCELADO'
                      ? 'Cancelada'
                      : confirmados === undefined
                        ? nomeTurno[item.viagem.turno]
                        : `${confirmados}/${resumos[item.id].capacidade} confirmados`}
                  </div>
                </button>
              )
            })}
          </Flex>
        </Secao>

        {trecho && (
          <>
            <Flex direction='column' bg='systemWhite' borderRadius='1.6rem' overflow='hidden' boxShadow='0 2px 10px rgba(21, 28, 42, 0.10)'>
              <Flex justifyContent='space-between' alignItems='center' p='1.2rem 2rem' style={{ background: statusVisual[trecho.status].fundo }}>
                <Text fontWeight='bold' fontSize='1.3rem' style={{ color: statusVisual[trecho.status].cor }}>
                  {statusVisual[trecho.status].label}
                </Text>
                {!encerrada(trecho) && faltaPara(trecho.saidaPrevistaEm, agora) && (
                  <Text fontWeight='bold' fontSize='1.3rem' color='prussianBlue'>
                    {faltaPara(trecho.saidaPrevistaEm, agora)}
                  </Text>
                )}
                {doHistorico && (
                  <button
                    type='button'
                    onClick={fecharHistorico}
                    style={{ background: 'transparent', border: 'none', color: '#2F5FD8', cursor: 'pointer', fontSize: '1.3rem', fontWeight: 700, padding: 0 }}
                  >
                    ✕ Fechar
                  </button>
                )}
              </Flex>
              <Flex direction='column' gap='1rem' p='2rem'>
                <Text fontSize='1.3rem' fontWeight='bold' style={{ color: sentidoVisual[trecho.sentido].cor }}>
                  {sentidoVisual[trecho.sentido].label} · {nomeTurno[trecho.viagem.turno]} · Rota {trecho.viagem.nomeRota}
                </Text>
                <Flex alignItems='baseline' gap='1rem'>
                  <Text fontSize='3rem' fontWeight='bold' color='prussianBlue'>
                    {hora(trecho.saidaPrevistaEm)}
                  </Text>
                  <Text color='blueSlate'>→ chegada {hora(trecho.chegadaPrevistaEm)}</Text>
                </Flex>
                <Text color='blueSlate' fontSize='1.3rem'>
                  {maiuscula(formatarDia(diaLocal(new Date(trecho.saidaPrevistaEm)), { weekday: 'long', day: 'numeric', month: 'long' }))}
                  {trecho.veiculo ? ` · ${trecho.veiculo.identificacao} (${trecho.veiculo.placa})` : ' · veículo a definir'}
                  {trecho.alocacao === 'EXTRA' ? ' · veículo extra' : ''}
                </Text>
              </Flex>
            </Flex>

            <Secao titulo='Lotação'>
              {!resumo ? (
                <Text color='blueSlate'>Carregando...</Text>
              ) : (
                <>
                  <Flex gap='1rem' style={{ flexWrap: 'wrap' }}>
                    <Indicador valor={resumo.totais.confirmados} rotulo='confirmados' cor='#2F5FD8' />
                    <Indicador valor={resumo.vagas} rotulo={resumo.vagas === 1 ? 'vaga livre' : 'vagas livres'} cor='#059669' />
                    {mostrarEmbarque ? (
                      <Indicador valor={`${resumo.totais.embarcados}/${resumo.totais.confirmados}`} rotulo='embarcaram' cor='#7C3AED' />
                    ) : (
                      <Indicador valor={comMovimento} rotulo={comMovimento === 1 ? 'parada com gente' : 'paradas com gente'} />
                    )}
                  </Flex>
                  <Box w='100%' h='0.9rem' bg='grey100' borderRadius='1rem' overflow='hidden' role='progressbar'
                    aria-label='Ocupação do veículo' aria-valuenow={resumo.totais.confirmados} aria-valuemin={0} aria-valuemax={resumo.capacidade}>
                    <Box w={`${ocupacao}%`} h='100%' bg='royalAzure' borderRadius='1rem' />
                  </Box>
                  <Text color='blueSlate' fontSize='1.3rem'>
                    {resumo.capacidade} lugares · {Math.round(ocupacao)}% ocupado ·{' '}
                    {resumo.confirmacoesEncerradas
                      ? 'a lista não muda mais por confirmação'
                      : 'confirmações ainda abertas, a lista pode mudar'}
                  </Text>
                  {trecho.status === 'CONCLUIDO' && !mostrarEmbarque && resumo.totais.confirmados > 0 && (
                    <Text color='blueSlate' fontSize='1.3rem'>
                      Os embarques não foram registrados nesta viagem.
                    </Text>
                  )}
                  {emAndamento && resumo.totais.confirmados > 0 && (
                    <Text color='royalAzure' fontSize='1.3rem' fontWeight='bold'>
                      Abra cada parada e toque em &quot;Embarcou&quot; quando o aluno subir. Quem não for marcado leva falta.
                    </Text>
                  )}
                </>
              )}
            </Secao>

            <Secao
              titulo='Paradas e alunos'
              extra={resumo && <Text color='blueSlate' fontSize='1.3rem'>{resumo.totais.confirmados} {resumo.totais.confirmados === 1 ? 'aluno' : 'alunos'}</Text>}
            >
              {!resumo ? (
                <Text color='blueSlate'>Carregando...</Text>
              ) : (
                <Flex direction='column'>
                  <Text color='blueSlate' fontSize='1.3rem' mb='1.2rem'>
                    {resumo.totais.confirmados === 0
                      ? 'Ninguém confirmou presença nesta viagem ainda.'
                      : 'Toque numa parada para ver quem embarca e quem desce nela.'}
                  </Text>
                  {resumo.paradas.map((parada, indice) => {
                    const ultima = indice === resumo.paradas.length - 1
                    const movimento = !parada.semMovimentacao
                    const aberta = movimento && paradaAberta === parada.id
                    return (
                      <Flex key={parada.id} gap='1.2rem' alignItems='stretch' style={{ opacity: movimento || parada.extremidade ? 1 : 0.55 }}>
                        <Flex direction='column' alignItems='center' w='1.4rem'>
                          <span aria-hidden style={{
                            background: movimento ? '#2F5FD8' : '#FFFFFF',
                            border: `2px solid ${movimento ? '#2F5FD8' : '#CBD5E1'}`,
                            borderRadius: '50%', flexShrink: 0, height: '1.2rem', marginTop: '0.4rem', width: '1.2rem',
                          }} />
                          {!ultima && <span aria-hidden style={{ background: '#E2E8F0', flex: 1, minHeight: '1.6rem', width: '2px' }} />}
                        </Flex>
                        <Flex direction='column' gap='0.4rem' pb={ultima ? 0 : '1.4rem'} flex={1}>
                          <button
                            type='button'
                            disabled={!movimento}
                            aria-expanded={movimento ? aberta : undefined}
                            onClick={() => setParadaAberta(aberta ? undefined : parada.id)}
                            style={{ background: 'transparent', border: 'none', cursor: movimento ? 'pointer' : 'default', display: 'flex',
                              flexDirection: 'column', gap: '0.4rem', padding: 0, textAlign: 'left', width: '100%' }}
                          >
                            <Flex justifyContent='space-between' gap='1rem' w='100%'>
                              <Text color='prussianBlue' fontWeight={movimento ? 'bold' : 'normal'}>
                                {parada.nome}
                              </Text>
                              {movimento && (
                                <Text color='royalAzure' fontSize='1.2rem' fontWeight='bold' style={{ whiteSpace: 'nowrap' }}>
                                  {aberta ? 'Fechar ▲' : 'Ver alunos ▼'}
                                </Text>
                              )}
                            </Flex>
                            <Text color='blueSlate' fontSize='1.2rem'>
                              {[parada.cidade, parada.endereco, parada.referencia].filter(Boolean).join(' · ')}
                            </Text>
                          </button>
                          <Flex gap='0.6rem' style={{ flexWrap: 'wrap' }}>
                            {parada.embarquesPrevistos > 0 && (
                              <Etiqueta
                                cor='#2F5FD8' fundo='#F0F6FF'
                                texto={emAndamento
                                  ? `↑ ${parada.embarcadosNaOrigem}/${parada.embarquesPrevistos} embarcaram`
                                  : `↑ ${parada.embarquesPrevistos} ${parada.embarquesPrevistos === 1 ? 'embarca' : 'embarcam'}`}
                              />
                            )}
                            {parada.desembarquesPrevistos > 0 && (
                              <Etiqueta cor='#059669' fundo='#ECFDF5'
                                texto={`↓ ${parada.desembarquesPrevistos} ${parada.desembarquesPrevistos === 1 ? 'desce' : 'descem'}`} />
                            )}
                            {emAndamento && parada.semEmbarqueNaOrigem > 0 && (
                              <Etiqueta cor='#B45309' fundo='#FFFBEB' texto={`${parada.semEmbarqueNaOrigem} ainda não embarcou`} />
                            )}
                            {parada.podeDispensar && <Etiqueta cor='#64748B' fundo='#F1F5F9' texto='Ninguém aqui · pode passar direto' />}
                          </Flex>
                          {aberta && (
                            <Flex direction='column' gap='1.2rem' mt='0.6rem' p='1.2rem' bg='grey200' borderRadius='1.2rem'>
                              {passageiros === null ? (
                                <Text color='blueSlate' fontSize='1.3rem'>Carregando alunos...</Text>
                              ) : (
                                [
                                  { titulo: 'Embarcam aqui', embarque: true, cor: '#2F5FD8', lista: passageiros.filter(p => p.origemId === parada.id), outra: (p: Passageiro) => `desce em ${paradaPorId.get(p.destinoId)?.nome ?? '—'}` },
                                  { titulo: 'Descem aqui', embarque: false, cor: '#059669', lista: passageiros.filter(p => p.destinoId === parada.id), outra: (p: Passageiro) => `embarca em ${paradaPorId.get(p.origemId)?.nome ?? '—'}` },
                                ].filter(grupo => grupo.lista.length > 0).map(grupo => (
                                  <Flex key={grupo.titulo} direction='column' gap='0.8rem'>
                                    <Flex justifyContent='space-between' alignItems='center'>
                                      <Text fontSize='1.2rem' fontWeight='bold' style={{ color: grupo.cor }}>
                                        {grupo.titulo} · {grupo.lista.length}
                                      </Text>
                                      {emAndamento && grupo.embarque && grupo.lista.some(p => p.embarques.length === 0) && (
                                        <button
                                          type='button'
                                          disabled={Boolean(leituraQr)}
                                          onClick={() => lerQr(grupo.lista)}
                                          style={{ background: '#132A4D', border: 'none', borderRadius: '1rem', color: '#FFFFFF', cursor: 'pointer',
                                            fontSize: '1.2rem', fontWeight: 700, minHeight: '3.2rem', padding: '0 1.2rem' }}
                                        >
                                          📷 Ler QR
                                        </button>
                                      )}
                                    </Flex>
                                    {[...grupo.lista].sort(porNome).map(passageiro => {
                                      const embarcou = passageiro.embarques.length > 0
                                      return (
                                        <Flex key={passageiro.id} justifyContent='space-between' alignItems='center' gap='1rem'>
                                          <Flex direction='column' gap='0.1rem' flex={1}>
                                            <Text color='prussianBlue' fontWeight='bold' fontSize='1.4rem'>
                                              {passageiro.estudante.usuario.nome}
                                            </Text>
                                            <Text color='blueSlate' fontSize='1.2rem'>
                                              Matrícula {passageiro.estudante.matricula} · {grupo.outra(passageiro)}
                                            </Text>
                                          </Flex>
                                          {emAndamento && grupo.embarque && !embarcou ? (
                                            <button
                                              type='button'
                                              disabled={registrando === passageiro.id}
                                              onClick={() => embarcar(passageiro)}
                                              aria-label={`Registrar embarque de ${passageiro.estudante.usuario.nome}`}
                                              style={{
                                                background: '#2F5FD8',
                                                border: 'none',
                                                borderRadius: '1rem',
                                                color: '#FFFFFF',
                                                cursor: 'pointer',
                                                fontSize: '1.3rem',
                                                fontWeight: 700,
                                                minHeight: '4rem',
                                                padding: '0 1.4rem',
                                                whiteSpace: 'nowrap',
                                              }}
                                            >
                                              {registrando === passageiro.id ? 'Registrando...' : '✓ Embarcou'}
                                            </button>
                                          ) : mostrarEmbarque && (
                                            <Flex alignItems='center' gap='0.6rem'>
                                              <Etiqueta
                                                texto={embarcou ? `Embarcou ${hora(passageiro.embarques[0].registradoEm)}` : 'Não embarcou'}
                                                cor={embarcou ? '#059669' : '#B45309'}
                                                fundo={embarcou ? '#ECFDF5' : '#FFFBEB'}
                                              />
                                              {emAndamento && grupo.embarque && embarcou && (
                                                <button
                                                  type='button'
                                                  disabled={registrando === passageiro.id}
                                                  onClick={() => desembarcar(passageiro)}
                                                  aria-label={`Desfazer embarque de ${passageiro.estudante.usuario.nome}`}
                                                  style={{ background: 'transparent', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '1.2rem', fontWeight: 700, padding: '0.4rem', textDecoration: 'underline' }}
                                                >
                                                  {registrando === passageiro.id ? '...' : 'Desfazer'}
                                                </button>
                                              )}
                                            </Flex>
                                          )}
                                        </Flex>
                                      )
                                    })}
                                  </Flex>
                                ))
                              )}
                            </Flex>
                          )}
                        </Flex>
                      </Flex>
                    )
                  })}
                </Flex>
              )}
            </Secao>

          </>
        )}

        {diasSeguintes.length > 0 && (
          <Secao titulo='Próximos dias'>
            {diasSeguintes.map(dia => {
              const doDia = proximos.filter(item => diaLocal(new Date(item.saidaPrevistaEm)) === dia)
              return (
                <Flex key={dia} justifyContent='space-between' gap='1rem'>
                  <Text color='prussianBlue' fontWeight='bold'>
                    {diaRelativo(dia, hoje)}
                  </Text>
                  <Text color='blueSlate' textAlign='right'>
                    {doDia.length} {doDia.length === 1 ? 'viagem' : 'viagens'} · {doDia.map(item => hora(item.saidaPrevistaEm)).join(', ')}
                  </Text>
                </Flex>
              )
            })}
          </Secao>
        )}

        {anteriores.length > 0 && (
          <Secao titulo='Últimos 30 dias' extra={<Text color='blueSlate' fontSize='1.3rem'>{anteriores.length}</Text>}>
            <Flex direction='column'>
              {anteriores.map(item => {
                const dia = diaLocal(new Date(item.saidaPrevistaEm))
                const ativo = item.id === selecionado
                return (
                  <button
                    key={item.id}
                    type='button'
                    aria-pressed={ativo}
                    onClick={() => {
                      // Tocar de novo na mesma viagem fecha os detalhes.
                      if (ativo) return fecharHistorico()
                      setPassageiros(null)
                      setSelecionado(item.id)
                      // Os detalhes ficam no topo da tela.
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    style={{
                      alignItems: 'center',
                      background: ativo ? '#F0F6FF' : 'transparent',
                      border: 'none',
                      borderBottom: '1px solid #F1F5F9',
                      cursor: 'pointer',
                      display: 'flex',
                      gap: '1rem',
                      justifyContent: 'space-between',
                      padding: '1rem 0.4rem',
                      textAlign: 'left',
                      width: '100%',
                    }}
                  >
                    <span style={{ color: '#132A4D', fontSize: '1.4rem', fontWeight: 700 }}>
                      {maiuscula(formatarDia(dia, { weekday: 'short', day: 'numeric', month: 'short' }))} · {hora(item.saidaPrevistaEm)}
                    </span>
                    <span style={{ color: '#64748B', fontSize: '1.3rem', textAlign: 'right' }}>
                      <span style={{ color: sentidoVisual[item.sentido].cor, fontWeight: 700 }}>{sentidoVisual[item.sentido].label}</span>
                      {' · '}
                      {item.viagem.nomeRota} · {encerrada(item) ? statusVisual[item.status].label : 'Não concluída'}
                    </span>
                  </button>
                )
              })}
            </Flex>
          </Secao>
        )}
      </Flex>
    </Flex>
  )
}

export default PainelMotorista
