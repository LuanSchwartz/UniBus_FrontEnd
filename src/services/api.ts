const TOKEN_KEY = 'unibus_token'

// Leituras repetidas entre telas ficam guardadas por pouco tempo: cada chamada ao back custa 1–2 s
// e várias telas pedem o mesmo dado. Quem altera um dado limpa a chave correspondente.
const cache = new Map<string, { expira: number; valor: Promise<unknown> }>()

// A última resposta também fica no aparelho, para a primeira tela aparecer na hora ao reabrir o app.
const SALVO = 'unibus_cache:'

export const ultimoValor = <T>(chave: string): T | undefined => {
  try {
    const salvo = localStorage.getItem(SALVO + chave)
    return salvo ? (JSON.parse(salvo) as T) : undefined
  } catch {
    return undefined
  }
}

// 5 min: as próprias alterações do usuário atualizam ou limpam o cache; o que muda por fora
// (operador cancela viagem, aprova recarga) aparece em até 5 min.
export const emCache = <T>(chave: string, buscar: () => Promise<T>, ms = 5 * 60_000): Promise<T> => {
  const guardado = cache.get(chave)
  if (guardado && guardado.expira > Date.now()) return guardado.valor as Promise<T>
  const valor = buscar()
  cache.set(chave, { expira: Date.now() + ms, valor })
  valor.then(
    dado => {
      try {
        localStorage.setItem(SALVO + chave, JSON.stringify(dado))
      } catch {
        // Sem espaço ou armazenamento bloqueado: segue só com a memória.
      }
    },
    // Falha não fica guardada: a próxima tela tenta de novo.
    () => cache.delete(chave),
  )
  return valor
}

// Ajusta um dado já guardado (memória e aparelho) sem buscar de novo; se não houver nada guardado, não faz nada.
export const atualizarCache = <T>(chave: string, mudar: (atual: T) => T) => {
  const guardado = cache.get(chave)
  if (guardado) guardado.valor = (guardado.valor as Promise<T>).then(mudar)
  const salvo = ultimoValor<T>(chave)
  if (salvo === undefined) return
  try {
    localStorage.setItem(SALVO + chave, JSON.stringify(mudar(salvo)))
  } catch {
    // Armazenamento indisponível: segue só com a memória.
  }
}

export const limparCache = (...chaves: string[]) => {
  const todas = chaves.length === 0
  if (todas) cache.clear()
  chaves.forEach(chave => cache.delete(chave))
  try {
    Object.keys(localStorage)
      .filter(item => item.startsWith(SALVO) && (todas || chaves.includes(item.slice(SALVO.length))))
      .forEach(item => localStorage.removeItem(item))
  } catch {
    // Armazenamento indisponível: não há nada salvo para apagar.
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string) => {
  limparCache()
  localStorage.setItem(TOKEN_KEY, token)
}
export const clearToken = () => {
  limparCache()
  localStorage.removeItem(TOKEN_KEY)
}

// Sessão de 1 h no back: enquanto a pessoa usa o app, troca o token por um novo depois de 30 min.
// Quem fica mais de 1 h parado precisa entrar de novo. Mesma conta, então o cache continua valendo.
const RENOVAR_APOS_MS = 30 * 60_000
let renovando: Promise<void> | null = null

const emitidoHa = (token: string) => {
  try {
    const { iat } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Date.now() - iat * 1000
  } catch {
    return 0
  }
}

const renovarSessao = (token: string) => {
  renovando ??= fetch('/api/v1/auth/renovar', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    .then(async res => {
      // Só troca se ninguém saiu ou entrou em outra conta enquanto isso.
      if (res.ok && getToken() === token) localStorage.setItem(TOKEN_KEY, (await res.json()).token)
    })
    .catch(() => undefined)
    .finally(() => {
      renovando = null
    })
}

export const api = async <T>(path: string, options: { method?: string; body?: unknown } = {}) => {
  const token = getToken()
  if (token && !path.startsWith('/auth/') && emitidoHa(token) > RENOVAR_APOS_MS) renovarSessao(token)
  // FormData (envio de arquivo) vai como multipart; o navegador define o Content-Type.
  const multipart = options.body instanceof FormData
  const res = await fetch(`/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: multipart ? (options.body as FormData) : options.body ? JSON.stringify(options.body) : undefined,
  })

  if (res.status === 204) return undefined as T

  const data = await res.json().catch(() => null)

  // Sessão expirada ou revogada: o token dura 1h e não há refresh no back.
  if (res.status === 401 && token) {
    clearToken()
    window.location.href = '/login'
  }
  // O status acompanha o erro para quem precisa distinguir, por exemplo, serviço desligado (503).
  if (!res.ok) throw Object.assign(new Error(data?.erro ?? 'Não foi possível conectar ao servidor'), { status: res.status })

  return data as T
}

export const login = async (email: string, senha: string) => {
  const { token } = await api<{ token: string }>('/auth/login', {
    method: 'POST',
    body: { email, senha },
  })
  setToken(token)
}

// O back só revoga a sessão quando este POST conclui. Se falhar, o token continua: a tela decide
// entre tentar de novo ou sair só deste aparelho (sairDesteAparelho).
export const logout = async () => {
  await api('/auth/logout', { method: 'POST' })
  clearToken()
}

export const sairDesteAparelho = () => clearToken()

export type Usuario = {
  id: string
  nome: string
  email: string
  telefone: string
  perfil: 'ESTUDANTE' | 'MOTORISTA' | 'OPERADOR'
  dataNascimento: string | null
  fotoUrl: string | null
  estudante: {
    curso: string | null
    cidadeOrigem: { nome: string } | null
    unidadeEnsino: { nome: string; pontoParadaId?: string; instituicaoEnsino: { nome: string } }
  } | null
}

export const perfilLabel = { ESTUDANTE: 'Estudante', MOTORISTA: 'Motorista', OPERADOR: 'Operador' }

export const getUsuario = () => emCache('usuario', () => api<Usuario>('/usuarios/me'))

// /usuarios/me não traz a situação do cadastro; só a rota do estudante traz.
export const getStatusCadastro = () =>
  emCache('cadastro', () => api<{ statusCadastro: string }>('/estudantes/me').then(e => e.statusCadastro))

// O back só permite ao próprio usuário alterar nome e telefone; o resto é feito pelo operador.
export const atualizarUsuario = async (dados: { nome?: string; telefone?: string }) => {
  const usuario = await api<Usuario>('/usuarios/me', { method: 'PATCH', body: dados })
  limparCache('usuario')
  return usuario
}

// A foto é privada: a rota exige o token, então não dá para usar a URL direto num <img>.
export const getFotoPerfil = async () => {
  const res = await fetch('/api/v1/usuarios/me/foto', { headers: { Authorization: `Bearer ${getToken()}` } })
  return res.ok ? URL.createObjectURL(await res.blob()) : null
}

export const FOTO_MAX_BYTES = 5 * 1024 * 1024

export const enviarFotoPerfil = (arquivo: File) => {
  const form = new FormData()
  form.set('foto', arquivo)
  return api<{ fotoUrl: string | null }>('/usuarios/me/foto', { method: 'PUT', body: form }).finally(() =>
    limparCache('usuario'),
  )
}

export const removerFotoPerfil = () =>
  api<{ fotoUrl: string | null }>('/usuarios/me/foto', { method: 'DELETE' }).finally(() => limparCache('usuario'))
