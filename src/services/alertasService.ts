import { api } from './api'

// Central de alertas do back: tudo que aconteceu com a conta (presença, rota, carteira, faltas, avisos...).
export type Tema =
  | 'CONFIRMACOES'
  | 'ALTERACOES_ROTA'
  | 'CANCELAMENTOS'
  | 'LEMBRETES'
  | 'AVISOS_OPERADOR'
  | 'NOVIDADES'
  | 'CARTEIRA'
  | 'DISCIPLINA'
  | 'OPERACAO'

export type Alerta = {
  id: string
  tema: Tema
  titulo: string
  mensagem: string
  criadoEm: string
  lidaEm: string | null
}

type Pagina = { dados: Alerta[]; meta: { pagina: number; temProxima: boolean } }

export const listarAlertas = (pagina = 1) => api<Pagina>(`/notificacoes/alertas?pagina=${pagina}&limite=30`)

export const contarNaoLidas = async () => (await api<{ quantidade: number }>('/notificacoes/nao-lidas')).quantidade

export const marcarLida = (id: string) => api<Alerta>(`/notificacoes/${id}/lida`, { method: 'PATCH' })
