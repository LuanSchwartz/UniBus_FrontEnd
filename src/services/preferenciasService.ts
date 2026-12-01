import { api, emCache, limparCache } from './api'

export type PreferenciasNotificacao = {
  ativadas: boolean
  confirmacoes: boolean
  alteracoesRota: boolean
  cancelamentos: boolean
  lembretes: boolean
  avisosOperador: boolean
  novidades: boolean
}

export const getPreferenciasNotificacao = () =>
  api<PreferenciasNotificacao>('/notificacoes/preferencias')

export const atualizarPreferenciasNotificacao = (dados: Partial<PreferenciasNotificacao>) =>
  api<PreferenciasNotificacao>('/notificacoes/preferencias', { method: 'PATCH', body: dados })

export type Turno = 'MANHA' | 'TARDE' | 'NOITE'

type Opcao = { id: string; nome: string }

export type PontoEmbarque = Opcao & { endereco: string | null }

export type OpcoesPreferencias = { rotas: Opcao[]; cidades: Opcao[]; pontosEmbarque?: PontoEmbarque[] }

// pontoEmbarqueId: parada de Pedro Osório (embarque na ida, desembarque na volta); null = primeira da ida.
export type Preferencias = {
  rotaIds: string[]
  cidadeIds: string[]
  turnos: Turno[]
  rotas: Opcao[]
  pontoEmbarqueId?: string | null
}

export const getOpcoesPreferencias = () => api<OpcoesPreferencias>('/preferencias/opcoes')

export const getPreferencias = () => emCache('preferencias', () => api<Preferencias>('/preferencias/me'))

export const atualizarPreferencias = (dados: Partial<Omit<Preferencias, 'rotas'>>) =>
  // As viagens guardadas usam o ponto de embarque escolhido aqui.
  api<Preferencias>('/preferencias/me', { method: 'PATCH', body: dados }).finally(() => limparCache('preferencias', 'viagens'))
