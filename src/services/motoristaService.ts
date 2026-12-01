import { api } from './api'
import { diaLocal, todasPaginas } from './viagensService'

type Sentido = 'IDA' | 'VOLTA'
type Turno = 'MANHA' | 'TARDE' | 'NOITE'
export type StatusTrecho = 'ABERTO' | 'FECHADO' | 'EM_ANDAMENTO' | 'CONCLUIDO' | 'CANCELADO'

export type Atendimento = {
  id: string
  sentido: Sentido
  status: StatusTrecho
  saidaPrevistaEm: string
  chegadaPrevistaEm: string
  iniciadoEm: string | null
  concluidoEm: string | null
  capacidade: number | null
  alocacao: 'VEICULO' | 'EXTRA'
  viagem: { nomeRota: string; turno: Turno }
  veiculo: { identificacao: string; placa: string; tipo: 'ONIBUS' | 'VAN'; capacidade: number } | null
}

export type ParadaResumo = {
  id: string
  ordem: number
  nome: string
  cidade: string
  endereco: string | null
  referencia: string | null
  embarquesPrevistos: number
  desembarquesPrevistos: number
  embarcadosNaOrigem: number
  semEmbarqueNaOrigem: number
  semMovimentacao: boolean
  extremidade: boolean
  podeDispensar: boolean
}

export type Resumo = {
  trechoId: string
  status: StatusTrecho
  confirmacoesEncerradas: boolean
  capacidade: number
  vagas: number
  totais: { confirmados: number; embarcados: number; semEmbarque: number }
  paradas: ParadaResumo[]
  geradoEm: string
}

export type Passageiro = {
  id: string
  origemId: string
  destinoId: string
  estudante: { matricula: string; usuario: { nome: string } }
  embarques: { id: string; registradoEm: string }[]
}

export type Convocacao = {
  id: string
  trechoId: string
  status: 'PENDENTE' | 'ACEITA' | 'RECUSADA' | 'EXPIRADA' | 'CANCELADA'
  responderAte: string
}

// Viagens do motorista a partir de hoje (inclui as de hoje já concluídas, para o resumo do dia).
export const listarAtendimentos = async () => {
  const hoje = diaLocal(new Date())
  const lista = await todasPaginas<Atendimento>('/operacao/trechos/me')
  return lista.filter(trecho => diaLocal(new Date(trecho.saidaPrevistaEm)) >= hoje)
}

export const obterResumo = (trechoId: string) => api<Resumo>(`/operacao/trechos/${trechoId}/resumo`)

export const listarPassageiros = (trechoId: string) =>
  todasPaginas<Passageiro>(`/operacao/trechos/${trechoId}/passageiros`)

export const listarConvocacoesPendentes = async () =>
  (await api<Convocacao[]>('/operacao/convocacoes/minhas?limite=50')).filter(
    convocacao => convocacao.status === 'PENDENTE' && new Date(convocacao.responderAte) > new Date(),
  )

export const responderConvocacao = (id: string, aceitar: boolean) =>
  api(`/operacao/convocacoes/${id}/responder`, { method: 'POST', body: { aceitar } })
