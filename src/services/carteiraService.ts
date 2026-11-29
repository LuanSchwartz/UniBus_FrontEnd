import { loadStripe } from '@stripe/stripe-js'

import { api, emCache } from './api'

export type Carteira = { id: string; saldo: string; limiteCredito: string }

type Movimentacao = {
  id: string
  tipo: 'RECARGA' | 'COBRANCA_CONFIRMACAO' | 'ESTORNO'
  valor: string
  criadoEm: string
  recargaId: string | null
  participacao: { trecho: { sentido: 'IDA' | 'VOLTA' } } | null
  movimentacaoOriginal: { id: string; recargaId: string | null } | null
}

export type Recarga = {
  id: string
  valor: string
  formaPagamento: 'PIX' | 'DINHEIRO'
  status: 'PENDENTE' | 'APROVADA' | 'REJEITADA' | 'CANCELADA'
  criadoEm: string
  analisadaEm: string | null
  observacaoAnalise: string | null
  identificadorPagamento?: string | null
  // Presente nas recargas pagas pela Stripe.
  pagamento?: { provedor: string; status: string; revisaoNecessaria: boolean } | null
  solicitadaPor?: { nome: string } | null
  analisadaPor?: { nome: string } | null
  // Lançamento que creditou o saldo e, se houver, o estorno dele.
  credito?: { id: string; estorno: { criadoEm: string; motivo: string | null } | null } | null
}

export type Transacao = {
  id: string
  titulo: string
  valor: number
  criadoEm: string
  tipo: 'entrada' | 'saida' | 'pendente' | 'recusada'
  // Depósitos levam ao comprovante (/deposito_realizado?id=...).
  recargaId?: string
  // Pix pela Stripe ainda pendente: tocar reabre o QR em vez do comprovante.
  pixPendente?: boolean
}

const timeZone = 'America/Sao_Paulo'

// O back serializa dinheiro como texto com duas casas ("10.50").
export const formatarMoeda = (valor: number | string) =>
  Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const formatarData = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { timeZone, day: 'numeric', month: 'short', year: 'numeric' })

export const formatarHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit' })

// O saldo muda por fora (aprovação de recarga), então fica guardado por menos tempo.
export const getCarteira = () => emCache('carteira', () => api<Carteira>('/carteira'), 60_000)

export const listarRecargas = async () =>
  (await api<{ dados: Recarga[] }>('/carteira/recargas?ordem=desc&limite=20')).dados

const tituloMovimentacao = (mov: Movimentacao) => {
  if (mov.tipo === 'RECARGA') return 'Depósito'
  if (mov.tipo === 'COBRANCA_CONFIRMACAO') {
    return mov.participacao ? `Passagem (${mov.participacao.trecho.sentido === 'IDA' ? 'ida' : 'volta'})` : 'Passagem'
  }
  return Number(mov.valor) > 0 ? 'Estorno de passagem' : 'Estorno de depósito'
}

// shortcut: mostra só as 20 movimentações e recargas mais recentes, paginar quando houver "ver mais".
export const listarTransacoes = async (): Promise<Transacao[]> => {
  const [{ dados: extrato }, recargas] = await Promise.all([
    api<{ dados: Movimentacao[] }>('/carteira/extrato?limite=20'),
    listarRecargas(),
  ])

  // Recargas aprovadas já aparecem no extrato; aqui entram só as que ainda não mexeram no saldo.
  const titulos = {
    PENDENTE: 'Aguardando confirmação',
    REJEITADA: 'Depósito recusado',
    // Pix da Stripe não pago no prazo é cancelado pelo back.
    CANCELADA: 'Depósito cancelado',
  } as const
  const pedidos: Transacao[] = recargas
    .filter(recarga => recarga.status !== 'APROVADA')
    .map(recarga => ({
      id: recarga.id,
      titulo: titulos[recarga.status as keyof typeof titulos],
      valor: Number(recarga.valor),
      criadoEm: recarga.criadoEm,
      tipo: recarga.status === 'PENDENTE' ? 'pendente' : 'recusada',
      recargaId: recarga.id,
      pixPendente: recarga.status === 'PENDENTE' && Boolean(recarga.pagamento),
    }))

  // Passagem cobrada e depois estornada se anula: some do histórico (o estorno é sempre mais novo que a cobrança).
  const estornosDePassagem = extrato.filter(
    mov => mov.tipo === 'ESTORNO' && mov.movimentacaoOriginal && !mov.movimentacaoOriginal.recargaId,
  )
  const anuladas = new Set(estornosDePassagem.flatMap(mov => [mov.id, mov.movimentacaoOriginal!.id]))

  const movimentacoes: Transacao[] = extrato.filter(mov => !anuladas.has(mov.id)).map(mov => ({
    id: mov.id,
    titulo: tituloMovimentacao(mov),
    valor: Math.abs(Number(mov.valor)),
    criadoEm: mov.criadoEm,
    tipo: Number(mov.valor) >= 0 ? 'entrada' : 'saida',
    recargaId: mov.tipo === 'RECARGA' ? (mov.recargaId ?? undefined) : undefined,
  }))

  return [...pedidos, ...movimentacoes].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
}

// A chave de idempotência evita pedido duplicado se o estudante tocar duas vezes ou repetir após erro de rede.
// PIX: Pix manual conferido pela secretaria. DINHEIRO: o aluno paga na secretaria e o operador confirma no painel.
export const solicitarRecarga = (valor: string, chaveIdempotencia: string, formaPagamento: 'PIX' | 'DINHEIRO' = 'PIX') =>
  api<Recarga>('/carteira/recargas', { method: 'POST', body: { valor, chaveIdempotencia, formaPagamento } })

export const SECRETARIA = {
  local: 'Secretaria de Educação - Rua Maximiano Tupinambá da Costa, s/nº',
  horario: 'Segunda a sexta, das 08:00 às 17:00 (fechada em feriados)',
}

// Aceita "10", "10,5" ou "10.50"; devolve o texto que o back espera ("10.50") ou null se inválido.
export const normalizarValor = (texto: string) => {
  const valor = texto.trim().replace(',', '.')
  if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(valor)) return null
  return Number(valor).toFixed(2)
}

export const RECARGA_MINIMA = 2

// Chave de exemplo: example.com não recebe e-mail, então não pode ser cadastrada como chave Pix real.
// Defina NEXT_PUBLIC_PIX_CHAVE com a chave da secretaria para receber pagamentos de verdade.
export const PIX_CHAVE = process.env.NEXT_PUBLIC_PIX_CHAVE ?? 'financeiro@example.com'
const PIX_NOME = 'UNIBUS'
const PIX_CIDADE = 'PEDRO OSORIO'

const campo = (id: string, valor: string) => `${id}${valor.length.toString().padStart(2, '0')}${valor}`

// CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no campo 63 do BR Code.
const crc16 = (texto: string) => {
  let crc = 0xffff
  for (const char of texto) {
    crc ^= char.charCodeAt(0) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

// Monta o "Pix copia e cola" (BR Code estático do Banco Central) que também vira o QR code.
export const pixCopiaECola = (valor: string, chave = PIX_CHAVE, nome = PIX_NOME, cidade = PIX_CIDADE) => {
  const payload =
    campo('00', '01') +
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave)) +
    campo('52', '0000') +
    campo('53', '986') +
    (valor ? campo('54', valor) : '') +
    campo('58', 'BR') +
    campo('59', nome.slice(0, 25)) +
    campo('60', cidade.slice(0, 15)) +
    campo('62', campo('05', '***')) +
    '6304'
  return payload + crc16(payload)
}

// Pix pela Stripe: o back cria o pagamento e credita o saldo sozinho quando a Stripe confirma.
// Só é usado com a chave pública configurada; sem ela, vale a recarga manual acima.
export const STRIPE_CHAVE = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''

export type RecargaPix = {
  id: string
  valor: string
  status: Recarga['status']
  statusPagamento: string
  revisaoNecessaria: boolean
  // Só existe enquanto há etapa de pagamento a fazer; não guardar em lugar nenhum.
  segredoCliente: string | null
}

export const solicitarPixStripe = (valor: string, chaveIdempotencia: string) =>
  api<RecargaPix>('/carteira/pix', { method: 'POST', body: { valor, chaveIdempotencia } })

export const consultarPixStripe = (id: string) => api<RecargaPix>(`/carteira/pix/${id}`)

export type QrPix = { codigo: string; expiraEm: number | null }

const lerQr = (paymentIntent: { next_action?: unknown } | undefined): QrPix | null => {
  const pix = (paymentIntent?.next_action as { pix_display_qr_code?: { data: string; expires_at?: number } } | null)
    ?.pix_display_qr_code
  return pix?.data ? { codigo: pix.data, expiraEm: pix.expires_at ?? null } : null
}

// Reabre o QR de um Pix já gerado. Devolve null se ele ainda não foi gerado (falta confirmar com o CPF).
export const retomarPixStripe = async (segredoCliente: string): Promise<QrPix | null> => {
  const stripe = await loadStripe(STRIPE_CHAVE)
  if (!stripe) throw new Error('Não foi possível carregar o pagamento. Tente novamente.')
  const { error, paymentIntent } = await stripe.retrievePaymentIntent(segredoCliente)
  if (error) throw new Error(error.message ?? 'Não foi possível carregar o Pix.')
  return lerQr(paymentIntent)
}

// Confirma o pagamento na Stripe e devolve o Pix copia e cola gerado por ela (o QR é montado a partir dele).
export const gerarPixStripe = async (
  segredoCliente: string,
  pagador: { nome: string; email: string; cpf: string },
): Promise<QrPix> => {
  const stripe = await loadStripe(STRIPE_CHAVE)
  if (!stripe) throw new Error('Não foi possível carregar o pagamento. Tente novamente.')
  const { error, paymentIntent } = await stripe.confirmPixPayment(
    segredoCliente,
    {
      payment_method: {
        // O Pix exige o CPF (tax_id), que a documentação da Stripe pede e os tipos do Stripe.js ainda não declaram.
        billing_details: {
          name: pagador.nome,
          // No modo de teste, este e-mail faz a Stripe simular o pagamento na hora (sem ele, demora ~3 min).
          email: STRIPE_CHAVE.startsWith('pk_test_') ? 'succeed_immediately@example.com' : pagador.email,
          tax_id: pagador.cpf,
        } as { name: string; email: string },
      },
    },
    { handleActions: false },
  )
  if (error) throw new Error(error.message ?? 'Não foi possível gerar o Pix.')
  const qr = lerQr(paymentIntent)
  if (!qr) throw new Error('A Stripe não devolveu o código Pix. Tente novamente.')
  return qr
}
