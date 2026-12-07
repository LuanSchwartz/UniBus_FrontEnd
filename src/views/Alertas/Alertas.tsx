import { Flex, Text } from '@nexpy/design-system'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

import { type Alerta, type Tema, listarAlertas, marcarLida } from '@/services/alertasService'
import { listarAvisos } from '@/services/avisosService'

const timeZone = 'America/Sao_Paulo'

const temaVisual: Record<Tema, { rotulo: string; cor: string; fundo: string }> = {
  CONFIRMACOES: { rotulo: 'Presença', cor: '#059669', fundo: '#ECFDF5' },
  ALTERACOES_ROTA: { rotulo: 'Rota', cor: '#7C3AED', fundo: '#F5F0FF' },
  CANCELAMENTOS: { rotulo: 'Cancelamento', cor: '#DC2626', fundo: '#FEF2F2' },
  LEMBRETES: { rotulo: 'Lembrete', cor: '#B45309', fundo: '#FFFBEB' },
  AVISOS_OPERADOR: { rotulo: 'Aviso', cor: '#2F5FD8', fundo: '#F0F6FF' },
  NOVIDADES: { rotulo: 'Novidade', cor: '#2F5FD8', fundo: '#F0F6FF' },
  CARTEIRA: { rotulo: 'Carteira', cor: '#059669', fundo: '#ECFDF5' },
  DISCIPLINA: { rotulo: 'Faltas', cor: '#DC2626', fundo: '#FEF2F2' },
  OPERACAO: { rotulo: 'Operação', cor: '#64748B', fundo: '#F1F5F9' },
}

// "agora", "há 5 min", "há 3 h", "ontem" ou "12/11 às 08:30".
const quando = (iso: string) => {
  const minutos = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutos < 1) return 'agora'
  if (minutos < 60) return `há ${minutos} min`
  if (minutos < 24 * 60) return `há ${Math.floor(minutos / 60)} h`
  const data = new Date(iso)
  const hora = data.toLocaleTimeString('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit' })
  if (minutos < 48 * 60) return `ontem às ${hora}`
  return `${data.toLocaleDateString('pt-BR', { timeZone, day: '2-digit', month: '2-digit' })} às ${hora}`
}

const Alertas = () => {
  const router = useRouter()
  const [alertas, setAlertas] = useState<Alerta[] | null>(null)
  const [pagina, setPagina] = useState(1)
  const [temMais, setTemMais] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  // Mensagens longas começam em 3 linhas; tocar no card abre e fecha.
  const [abertos, setAbertos] = useState<Set<string>>(new Set())
  // shortcut: a notificação não traz o aviso de origem, então casa por título + mensagem com a lista de avisos;
  // aviso expirado some da lista e fica sem nível. Upgrade: o back mandar aviso.importante na notificação.
  const [importancia, setImportancia] = useState<Map<string, boolean>>(new Map())

  useEffect(() => {
    listarAvisos()
      .then(avisos => setImportancia(new Map(avisos.map(aviso => [`${aviso.mensageTitle}
${aviso.mensageDescription}`, aviso.importante]))))
      .catch(() => undefined)
  }, [])

  const carregar = async (numero: number) => {
    setCarregando(true)
    try {
      const resposta = await listarAlertas(numero)
      setAlertas(atual => (numero === 1 ? resposta.dados : [...(atual ?? []), ...resposta.dados]))
      setTemMais(resposta.meta.temProxima)
      setPagina(numero)
    } catch (error) {
      setErro((error as Error).message)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void Promise.resolve(1).then(carregar)
  }, [])

  const lerAlerta = (alerta: Alerta) => {
    if (alerta.lidaEm) return
    const agora = new Date().toISOString()
    setAlertas(lista => (lista ?? []).map(item => (item.id === alerta.id ? { ...item, lidaEm: agora } : item)))
    // Se falhar, volta a aparecer como não lida na próxima abertura; não vale travar a tela.
    marcarLida(alerta.id).catch(() => undefined)
  }

  const naoLidas = (alertas ?? []).filter(alerta => !alerta.lidaEm)
  const lerTodas = () => naoLidas.forEach(lerAlerta)

  return (
    <Flex direction='column' bg='grey200' minHeight='100vh' pb='10rem'>
      <Flex bg='systemWhite' alignItems='center' justifyContent='center' p='2rem' position='relative'>
        <button
          type='button'
          aria-label='Voltar'
          onClick={() => router.back()}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#132A4D',
            cursor: 'pointer',
            fontSize: '2.6rem',
            left: '2rem',
            lineHeight: 1,
            padding: 0,
            position: 'absolute',
          }}
        >
          ←
        </button>
        <Text fontSize='2rem' fontWeight='bold' color='prussianBlue'>
          Notificações
        </Text>
      </Flex>

      <Flex justifyContent='space-between' alignItems='center' p='1.6rem 2rem 0.8rem'>
        <Text color='blueSlate' variant='caption'>
          {alertas === null
            ? 'Carregando...'
            : naoLidas.length
              ? `${naoLidas.length} ${naoLidas.length === 1 ? 'não lida' : 'não lidas'}`
              : 'Tudo lido'}
        </Text>
        {naoLidas.length > 0 && (
          <button
            type='button'
            onClick={lerTodas}
            style={{ background: 'transparent', border: 'none', color: '#2F5FD8', cursor: 'pointer', fontSize: '1.3rem', fontWeight: 700, padding: 0 }}
          >
            Marcar todas como lidas
          </button>
        )}
      </Flex>

      <Flex direction='column' gap='0.8rem' px='2rem'>
        {erro && (
          <Text color='systemDanger' textAlign='center' role='alert'>
            {erro}
          </Text>
        )}
        {alertas?.length === 0 && !erro && (
          <Flex direction='column' alignItems='center' gap='0.6rem' mt='4rem'>
            <Text fontSize='3rem'>🔔</Text>
            <Text color='prussianBlue' fontWeight='bold'>
              Nenhuma notificação por aqui
            </Text>
            <Text color='blueSlate' variant='caption' textAlign='center'>
              Confirmações, mudanças de rota, lembretes e recargas aparecem nesta lista.
            </Text>
          </Flex>
        )}
        {(alertas ?? []).map(alerta => {
          const visual = temaVisual[alerta.tema] ?? temaVisual.OPERACAO
          const lida = Boolean(alerta.lidaEm)
          const importante = alerta.tema === 'AVISOS_OPERADOR' ? importancia.get(`${alerta.titulo}
${alerta.mensagem}`) : undefined
          const longo = alerta.mensagem.length > 140
          const aberto = abertos.has(alerta.id)
          return (
            <button
              key={alerta.id}
              type='button'
              onClick={() => {
                lerAlerta(alerta)
                if (longo) setAbertos(atual => {
                  const novo = new Set(atual)
                  if (aberto) novo.delete(alerta.id)
                  else novo.add(alerta.id)
                  return novo
                })
              }}
              aria-expanded={longo ? aberto : undefined}
              aria-label={`${lida ? '' : 'Não lida. '}${alerta.titulo}`}
              style={{
                background: lida ? '#FFFFFF' : '#F8FBFF',
                border: `1px solid ${lida ? '#EEF2F7' : '#DCEAFF'}`,
                borderRadius: '1.4rem',
                cursor: lida && !longo ? 'default' : 'pointer',
                display: 'flex',
                gap: '1.2rem',
                padding: '1.4rem',
                textAlign: 'left',
                width: '100%',
              }}
            >
              <span
                aria-hidden
                style={{
                  background: lida ? 'transparent' : '#2F5FD8',
                  borderRadius: '50%',
                  flexShrink: 0,
                  height: '0.9rem',
                  marginTop: '0.6rem',
                  width: '0.9rem',
                }}
              />
              <Flex direction='column' gap='0.4rem' flex={1}>
                <Flex justifyContent='space-between' alignItems='center' gap='1rem'>
                  <Flex gap='0.6rem' alignItems='center'>
                    <span
                      style={{ background: visual.fundo, borderRadius: '1rem', color: visual.cor, fontSize: '1.1rem', fontWeight: 700, padding: '0.2rem 0.8rem' }}
                    >
                      {visual.rotulo}
                    </span>
                    {importante !== undefined && (
                      <span
                        style={{ background: importante ? '#FEF2F2' : '#F1F5F9', borderRadius: '1rem', color: importante ? '#DC2626' : '#64748B',
                          fontSize: '1.1rem', fontWeight: 700, padding: '0.2rem 0.8rem' }}
                      >
                        {importante ? '⚠ Importante' : 'Informativo'}
                      </span>
                    )}
                  </Flex>
                  <Text color='blueSlate' fontSize='1.2rem' style={{ whiteSpace: 'nowrap' }}>
                    {quando(alerta.criadoEm)}
                  </Text>
                </Flex>
                <Text color='prussianBlue' fontWeight={lida ? 'normal' : 'bold'}>
                  {alerta.titulo}
                </Text>
                <Text
                  color='blueSlate'
                  fontSize='1.3rem'
                  lineHeight='1.5'
                  style={{
                    whiteSpace: 'pre-line',
                    ...(longo && !aberto
                      ? { display: '-webkit-box', overflow: 'hidden', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3 }
                      : {}),
                  }}
                >
                  {alerta.mensagem}
                </Text>
                {longo && (
                  <Text color='royalAzure' fontSize='1.2rem' fontWeight='bold'>
                    {aberto ? 'Mostrar menos' : 'Ler mais'}
                  </Text>
                )}
              </Flex>
            </button>
          )
        })}
        {temMais && (
          <button
            type='button'
            disabled={carregando}
            onClick={() => carregar(pagina + 1)}
            style={{ background: 'transparent', border: 'none', color: '#2F5FD8', cursor: 'pointer', fontWeight: 700, padding: '1.2rem' }}
          >
            {carregando ? 'Carregando...' : 'Ver mais antigas'}
          </button>
        )}
      </Flex>
    </Flex>
  )
}

export default Alertas
