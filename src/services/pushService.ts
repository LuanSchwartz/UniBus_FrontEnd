import { api } from './api'

// Web Push: o back entrega o aviso ao serviço do navegador e o public/sw.js mostra na tela.
type Configuracao = { habilitado: boolean; chavePublica: string | null }

export const pushSuportado = () =>
  typeof window !== 'undefined' &&
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

// A chave pública VAPID vem em base64url; o navegador quer os bytes.
const paraBytes = (base64: string) => {
  const texto = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(texto, letra => letra.charCodeAt(0))
}

const inscricaoAtual = async () => {
  const registro = await navigator.serviceWorker.getRegistration()
  return (await registro?.pushManager.getSubscription()) ?? null
}

export const pushConfigurado = async () =>
  pushSuportado() && (await api<Configuracao>('/notificacoes/push/configuracao')).habilitado

// Ativo de verdade só quando o navegador tem a inscrição e a permissão segue concedida.
export const pushAtivo = async () =>
  pushSuportado() && Notification.permission === 'granted' && Boolean(await inscricaoAtual())

export const ativarPush = async () => {
  const { habilitado, chavePublica } = await api<Configuracao>('/notificacoes/push/configuracao')
  if (!habilitado || !chavePublica) throw new Error('As notificações no celular ainda não estão ligadas no servidor.')
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Permissão negada. Libere as notificações do UniBus nas configurações do navegador.')
  }
  const registro = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const inscricao =
    (await registro.pushManager.getSubscription()) ??
    (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(chavePublica) }))
  const registrar = (alvo: PushSubscription) =>
    api<{ id: string }>('/notificacoes/push/inscricoes', { method: 'POST', body: alvo.toJSON() })
  let registrado
  try {
    registrado = await registrar(inscricao)
  } catch (erro) {
    // 409: a inscrição ainda está ligada a outra conta. Recria no navegador e tenta de novo.
    if ((erro as { status?: number }).status !== 409) throw erro
    await inscricao.unsubscribe()
    registrado = await registrar(
      await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(chavePublica) }),
    )
  }
  try {
    localStorage.setItem(CHAVE_ID, registrado.id)
  } catch {
    // Sem armazenamento: o desligar manual só remove do navegador.
  }
}

const CHAVE_ID = 'unibus_push_id'

// Desliga no back (quando sabe o id deste aparelho) e remove a inscrição do navegador.
// lembrarNoBack=false no logout: o back já encerra as inscrições da sessão.
export const desativarPush = async (lembrarNoBack = true) => {
  if (!pushSuportado()) return
  let id: string | null = null
  try {
    id = localStorage.getItem(CHAVE_ID)
    localStorage.removeItem(CHAVE_ID)
  } catch {
    // Armazenamento bloqueado: segue só com o navegador.
  }
  if (lembrarNoBack && id) await api(`/notificacoes/push/inscricoes/${id}`, { method: 'DELETE' }).catch(() => undefined)
  await (await inscricaoAtual())?.unsubscribe()
}

// No login, liga a inscrição que o navegador já tem à conta que acabou de entrar.
export const religarPush = async () => {
  if (!pushSuportado() || Notification.permission !== 'granted' || !(await inscricaoAtual())) return
  await ativarPush().catch(() => undefined)
}
