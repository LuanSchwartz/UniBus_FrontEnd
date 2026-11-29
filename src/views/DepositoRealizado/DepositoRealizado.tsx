import { Flex, Text } from '@nexpy/design-system'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { type ReactNode, useEffect, useState } from 'react'

import { getUsuario } from '@/services/api'
import { baixarComprovantePdf } from '@/services/comprovantePdf'

import {
  type Recarga,
  formatarData,
  formatarHora,
  formatarMoeda,
  SECRETARIA,
  listarRecargas,
} from '@/services/carteiraService'

import aguardando from '../../../icons/aguardando.svg'
import icone_certo from '../../../icons/icone_certo.svg'
import carteira_azul from '../../../icons/carteira_azul.svg'

const quando = (iso: string) => `${formatarData(iso)} às ${formatarHora(iso)}`

const corStatus = {
  PENDENTE: { fundo: 'ochre', circulo: '#F59E0B', icone: aguardando },
  APROVADA: { fundo: 'turfeGreen', circulo: '#10B981', icone: icone_certo },
  REJEITADA: { fundo: 'snow', circulo: '#E91546', icone: aguardando },
  CANCELADA: { fundo: 'snow', circulo: '#E91546', icone: aguardando },
} as const

const rotuloStatus = { PENDENTE: 'Aguardando confirmação', APROVADA: 'Aprovado', REJEITADA: 'Recusado', CANCELADA: 'Cancelado' }

// Título e explicação de cada situação, considerando se o Pix é da Stripe (automático) ou conferido pela secretaria.
const situacao = (recarga: Recarga) => {
  const stripe = Boolean(recarga.pagamento)
  if (recarga.pagamento?.revisaoNecessaria) {
    return { titulo: 'Em análise', texto: 'Este pagamento precisa de uma conferência da secretaria antes de qualquer ajuste.' }
  }
  if (recarga.status === 'PENDENTE' && recarga.formaPagamento === 'DINHEIRO') {
    return {
      titulo: 'Pague na secretaria',
      texto: `Leve ${formatarMoeda(recarga.valor)} em dinheiro à secretaria. O saldo entra assim que o atendente confirmar.`,
    }
  }
  if (recarga.status === 'PENDENTE') {
    return stripe
      ? { titulo: 'Aguardando pagamento', texto: 'Pague o Pix pelo app do seu banco. O saldo entra sozinho assim que o banco confirmar.' }
      : { titulo: 'Solicitação enviada', texto: 'A secretaria vai conferir o Pix. O saldo é atualizado após a aprovação.' }
  }
  if (recarga.status === 'APROVADA') {
    return recarga.credito?.estorno
      ? { titulo: 'Depósito estornado', texto: 'Este depósito foi aprovado e depois estornado: o valor saiu da carteira.' }
      : { titulo: 'Depósito aprovado', texto: 'O valor foi creditado na sua carteira.' }
  }
  if (recarga.status === 'REJEITADA') {
    return { titulo: 'Depósito recusado', texto: 'A secretaria não confirmou este pagamento. Nenhum valor entrou na carteira.' }
  }
  return {
    titulo: 'Depósito cancelado',
    texto: stripe
      ? 'O Pix não foi pago dentro do prazo e o pedido foi cancelado. Nenhum valor foi cobrado.'
      : 'Este pedido foi cancelado. Nenhum valor entrou na carteira.',
  }
}

const formaPagamento = (recarga: Recarga) =>
  recarga.formaPagamento === 'DINHEIRO'
    ? 'Dinheiro na secretaria'
    : recarga.pagamento
      ? 'Pix (confirmação automática)'
      : 'Pix (conferido pela secretaria)'

const Secao = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <Flex direction='column' gap='1rem' bg='systemWhite' border='1px solid #E2E8F0' borderRadius='1.6rem' p='1.4rem'>
    <Flex alignItems='center' gap='0.9rem'>
      <Image src={carteira_azul} alt='' width={16} height={16} />
      <Text color='prussianBlue' fontWeight='bold'>
        {titulo}
      </Text>
    </Flex>
    {children}
  </Flex>
)

const Linha = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <Flex justifyContent='space-between' alignItems='flex-start' gap='1.2rem'>
    <Text color='coolSteal' variant='caption' style={{ flexShrink: 0 }}>
      {rotulo}
    </Text>
    <Text color='prussianBlue' variant='caption' textAlign='right' style={{ overflowWrap: 'anywhere' }}>
      {children}
    </Text>
  </Flex>
)

type Etapa = { titulo: string; quando?: string | null; detalhe?: string | null; cor: string }

// Linha do tempo do depósito, do pedido até o crédito (ou a recusa, o cancelamento ou o estorno).
const etapas = (recarga: Recarga): Etapa[] => {
  const lista: Etapa[] = [
    { titulo: 'Depósito solicitado', quando: recarga.criadoEm, detalhe: recarga.solicitadaPor?.nome, cor: '#2563EB' },
  ]
  if (recarga.status === 'PENDENTE') {
    lista.push({
      titulo: recarga.pagamento
        ? 'Aguardando o pagamento do Pix'
        : recarga.formaPagamento === 'DINHEIRO'
          ? 'Aguardando o pagamento na secretaria'
          : 'Aguardando conferência da secretaria',
      cor: '#F59E0B',
    })
  }
  if (recarga.status === 'APROVADA') {
    lista.push({
      titulo: recarga.pagamento
        ? 'Pagamento confirmado pelo banco'
        : recarga.formaPagamento === 'DINHEIRO'
          ? 'Pagamento recebido na secretaria'
          : 'Pagamento conferido pela secretaria',
      quando: recarga.analisadaEm,
      detalhe: recarga.analisadaPor?.nome,
      cor: '#10B981',
    })
    lista.push({ titulo: `${formatarMoeda(recarga.valor)} creditados na carteira`, quando: recarga.analisadaEm, cor: '#10B981' })
    if (recarga.credito?.estorno) {
      lista.push({
        titulo: 'Valor estornado da carteira',
        quando: recarga.credito.estorno.criadoEm,
        detalhe: recarga.credito.estorno.motivo,
        cor: '#E91546',
      })
    }
  }
  if (recarga.status === 'REJEITADA') {
    lista.push({ titulo: 'Depósito recusado', quando: recarga.analisadaEm, detalhe: recarga.observacaoAnalise, cor: '#E91546' })
  }
  if (recarga.status === 'CANCELADA') {
    lista.push({ titulo: 'Depósito cancelado', quando: recarga.analisadaEm, detalhe: recarga.observacaoAnalise, cor: '#E91546' })
  }
  return lista
}

const botao = (cor: string) =>
  ({
    background: cor,
    border: 'none',
    borderRadius: '1.2rem',
    color: '#FFFFFF',
    cursor: 'pointer',
    fontSize: '1.3rem',
    fontWeight: 'bold',
    minHeight: '4.4rem',
    width: '100%',
  }) as const

const botaoCopiar = {
  background: 'transparent',
  border: 'none',
  color: '#2563EB',
  cursor: 'pointer',
  fontSize: '1.2rem',
  fontWeight: 'bold',
} as const

const DepositoRealizado = () => {
  const router = useRouter()
  const recargaId = typeof router.query.id === 'string' ? router.query.id : ''
  const [recargas, setRecargas] = useState<Recarga[] | null>(null)
  const [erro, setErro] = useState('')
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [erroPdf, setErroPdf] = useState('')
  const [copiado, setCopiado] = useState('')

  useEffect(() => {
    listarRecargas()
      .then(setRecargas)
      .catch(error => setErro(error.message))
  }, [])

  // shortcut: o back não tem rota de recarga por id; só acha entre as 20 mais recentes.
  const recarga = recargaId ? recargas?.find(item => item.id === recargaId) : recargas?.[0]

  if (!recarga) {
    return (
      <Text color={erro ? 'systemDanger' : 'blueSlate'} textAlign='center' mt='4rem'>
        {erro || (recargas ? 'Depósito não encontrado.' : 'Carregando...')}
      </Text>
    )
  }

  const cores = corStatus[recarga.status]
  const { titulo, texto } = situacao(recarga)
  const pixPendente = recarga.status === 'PENDENTE' && Boolean(recarga.pagamento)

  const copiar = async (rotulo: string, valor: string) => {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(rotulo)
    } catch {
      setCopiado('')
    }
  }

  const baixarPdf = async () => {
    setErroPdf('')
    setGerandoPdf(true)
    try {
      const usuario = await getUsuario()
      await baixarComprovantePdf(recarga, { nome: usuario.nome, email: usuario.email })
    } catch {
      setErroPdf('Não foi possível gerar o PDF. Tente novamente.')
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <Flex direction='column' bg='grey200' minHeight='100vh' pb='10rem'>
      <Flex bg='systemWhite' alignItems='center' justifyContent='center' p='2rem' position='relative'>
        <button
          aria-label='Voltar para a carteira'
          onClick={() => router.push('/carteira')}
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
          Detalhes do depósito
        </Text>
      </Flex>

      <Flex direction='column' gap='1.4rem' p='1.6rem'>
        <Flex alignItems='center' bg={cores.fundo} borderRadius='1.6rem' gap='1rem' p='1.2rem'>
          <Flex
            alignItems='center'
            bg={cores.circulo}
            borderRadius='50%'
            h='3.6rem'
            justifyContent='center'
            minWidth='3.6rem'
            w='3.6rem'
          >
            <Image src={cores.icone} alt='' width={18} height={18} />
          </Flex>
          <Flex direction='column' gap='0.2rem'>
            <Text color='prussianBlue' fontWeight='bold'>
              {titulo}
            </Text>
            <Text color='blueSlate' variant='caption'>
              {texto}
            </Text>
          </Flex>
        </Flex>

        <Flex direction='column' alignItems='center' gap='0.2rem' py='0.8rem'>
          <Text color='coolSteal' variant='caption'>
            Valor do depósito
          </Text>
          <Text color='prussianBlue' fontSize='3.2rem' fontWeight='bold'>
            {formatarMoeda(recarga.valor)}
          </Text>
        </Flex>

        {recarga.status === 'PENDENTE' && recarga.formaPagamento === 'DINHEIRO' && (
          <Secao titulo='Onde pagar'>
            <Linha rotulo='Local'>{SECRETARIA.local}</Linha>
            <Linha rotulo='Horário'>{SECRETARIA.horario}</Linha>
            <Linha rotulo='Valor a pagar'>{formatarMoeda(recarga.valor)}</Linha>
            <Text color='coolSteal' fontSize='1.1rem'>
              Informe seu nome ou o código do depósito (abaixo, em Identificação) ao atendente.
            </Text>
          </Secao>
        )}

        <Secao titulo='Informações'>
          <Linha rotulo='Situação'>{rotuloStatus[recarga.status]}</Linha>
          <Linha rotulo='Forma de pagamento'>{formaPagamento(recarga)}</Linha>
          {recarga.solicitadaPor && <Linha rotulo='Solicitado por'>{recarga.solicitadaPor.nome}</Linha>}
          <Linha rotulo='Solicitado em'>{quando(recarga.criadoEm)}</Linha>
          {recarga.analisadaEm && recarga.status !== 'PENDENTE' && (
            <Linha rotulo={{ APROVADA: 'Aprovado em', REJEITADA: 'Recusado em', CANCELADA: 'Cancelado em' }[recarga.status]}>
              {quando(recarga.analisadaEm)}
            </Linha>
          )}
          {recarga.status !== 'PENDENTE' && (
            <Linha rotulo='Analisado por'>
              {recarga.analisadaPor?.nome ?? (recarga.pagamento ? 'Automático (Stripe)' : '—')}
            </Linha>
          )}
          {recarga.observacaoAnalise && <Linha rotulo='Observação'>{recarga.observacaoAnalise}</Linha>}
        </Secao>

        <Secao titulo='Linha do tempo'>
          <Flex direction='column'>
            {etapas(recarga).map((etapa, indice, todas) => (
              <Flex key={etapa.titulo} gap='1.2rem' alignItems='stretch'>
                <Flex direction='column' alignItems='center' w='1.2rem'>
                  <span
                    aria-hidden
                    style={{
                      background: etapa.cor,
                      borderRadius: '50%',
                      flexShrink: 0,
                      height: '1.2rem',
                      marginTop: '0.3rem',
                      width: '1.2rem',
                    }}
                  />
                  {indice < todas.length - 1 && (
                    <span aria-hidden style={{ background: '#E2E8F0', flex: 1, minHeight: '1.6rem', width: '2px' }} />
                  )}
                </Flex>
                <Flex direction='column' gap='0.1rem' pb={indice < todas.length - 1 ? '1.4rem' : 0}>
                  <Text color='prussianBlue' fontWeight='bold' variant='caption'>
                    {etapa.titulo}
                  </Text>
                  {etapa.quando && (
                    <Text color='coolSteal' fontSize='1.1rem'>
                      {quando(etapa.quando)}
                    </Text>
                  )}
                  {etapa.detalhe && (
                    <Text color='blueSlate' fontSize='1.1rem'>
                      {etapa.detalhe}
                    </Text>
                  )}
                </Flex>
              </Flex>
            ))}
          </Flex>
        </Secao>

        <Secao titulo='Identificação'>
          <Flex alignItems='center' justifyContent='space-between' gap='1rem'>
            <Flex direction='column' gap='0.2rem' minWidth={0}>
              <Text color='coolSteal' variant='caption'>
                ID do depósito
              </Text>
              <Text color='prussianBlue' fontSize='1.1rem' style={{ overflowWrap: 'anywhere' }}>
                {recarga.id}
              </Text>
            </Flex>
            <button type='button' onClick={() => copiar('deposito', recarga.id)} style={botaoCopiar}>
              {copiado === 'deposito' ? 'Copiado!' : 'Copiar'}
            </button>
          </Flex>
          {recarga.identificadorPagamento && (
            <Flex alignItems='center' justifyContent='space-between' gap='1rem'>
              <Flex direction='column' gap='0.2rem' minWidth={0}>
                <Text color='coolSteal' variant='caption'>
                  ID do pagamento
                </Text>
                <Text color='prussianBlue' fontSize='1.1rem' style={{ overflowWrap: 'anywhere' }}>
                  {recarga.identificadorPagamento}
                </Text>
              </Flex>
              <button
                type='button'
                onClick={() => copiar('pagamento', recarga.identificadorPagamento!)}
                style={botaoCopiar}
              >
                {copiado === 'pagamento' ? 'Copiado!' : 'Copiar'}
              </button>
            </Flex>
          )}
          <Text color='coolSteal' fontSize='1.1rem'>
            Informe esses códigos à secretaria se precisar de ajuda com este depósito.
          </Text>
        </Secao>

        {pixPendente && (
          <button
            type='button'
            onClick={() => router.push({ pathname: '/depositar_pix', query: { recarga: recarga.id } })}
            style={botao('#2874E8')}
          >
            Ver QR code e pagar
          </button>
        )}

        {recarga.status === 'APROVADA' && !recarga.credito?.estorno && (
          <Flex direction='column' gap='0.6rem'>
            <button
              type='button'
              disabled={gerandoPdf}
              onClick={baixarPdf}
              style={{ ...botao('#2874E8'), cursor: gerandoPdf ? 'wait' : 'pointer', opacity: gerandoPdf ? 0.7 : 1 }}
            >
              {gerandoPdf ? 'Gerando PDF...' : 'Baixar comprovante (PDF)'}
            </button>
            {erroPdf && (
              <Text color='systemDanger' variant='caption' textAlign='center' role='alert'>
                {erroPdf}
              </Text>
            )}
          </Flex>
        )}
      </Flex>
    </Flex>
  )
}

export default DepositoRealizado
