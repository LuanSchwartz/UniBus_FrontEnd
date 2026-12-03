import { Flex, Text } from '@nexpy/design-system'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { type FormEvent, useState } from 'react'

import { api } from '@/services/api'

import logo from '../../../icons/logo.svg'

// Mesmas regras do back (senhaSchema): conferidas aqui para avisar antes de enviar.
const regras = [
  { texto: 'Pelo menos 8 caracteres', ok: (s: string) => s.length >= 8 },
  { texto: 'Uma letra maiúscula', ok: (s: string) => /[A-Z]/.test(s) },
  { texto: 'Uma letra minúscula', ok: (s: string) => /[a-z]/.test(s) },
  { texto: 'Um número', ok: (s: string) => /[0-9]/.test(s) },
  { texto: 'Um símbolo', ok: (s: string) => /[^a-zA-Z0-9]/.test(s) },
]

const campo = {
  border: '1px solid #CBD5E1',
  borderRadius: '0.8rem',
  fontSize: '1.2rem',
  minHeight: '3.8rem',
  padding: '0 1.2rem',
  width: '100%',
} as const

const botao = {
  background: '#2167E8',
  border: 'none',
  borderRadius: '0.8rem',
  color: '#FFFFFF',
  cursor: 'pointer',
  fontSize: '1.4rem',
  fontWeight: 'bold',
  minHeight: '3.8rem',
} as const

const link = {
  background: 'transparent',
  border: 'none',
  color: '#1769E0',
  cursor: 'pointer',
  fontSize: '1.3rem',
  fontWeight: 'bold',
  padding: '0.4rem',
} as const

const Rotulo = ({ children }: { children: string }) => (
  <Text color='prussianBlue' fontSize='1.5rem' fontWeight='bold'>
    {children}
  </Text>
)

const RecuperarSenha = () => {
  const router = useRouter()
  const [etapa, setEtapa] = useState<'email' | 'codigo' | 'pronto'>('email')
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const senhaValida = regras.every(regra => regra.ok(senha))

  const enviar = async (acao: () => Promise<void>) => {
    setErro('')
    setEnviando(true)
    try {
      await acao()
    } catch (error) {
      setErro((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const pedirCodigo = (event: FormEvent) => {
    event.preventDefault()
    void enviar(async () => {
      await api('/auth/recuperar-senha', { method: 'POST', body: { email: email.trim() } })
      setEtapa('codigo')
    })
  }

  const redefinir = (event: FormEvent) => {
    event.preventDefault()
    if (!senhaValida) return setErro('A nova senha ainda não atende a todas as regras.')
    void enviar(async () => {
      await api('/auth/redefinir-senha', {
        method: 'POST',
        body: { email: email.trim(), codigo: codigo.trim(), novaSenha: senha },
      })
      setEtapa('pronto')
    })
  }

  return (
    <Flex alignItems='center' bg='systemWhite' direction='column' minHeight='100vh' px='1.8rem' pt='2.4rem'>
      <Image src={logo} alt='Ônibus UniBus' />

      <Flex alignItems='center' direction='column' gap='0.4rem' mt='2.4rem' maxWidth='38rem'>
        <Text color='prussianBlue' fontSize='2rem' fontWeight='bold'>
          {etapa === 'pronto' ? 'Senha alterada' : 'Recuperar senha'}
        </Text>
        <Text color='blueSlate' fontSize='1.4rem' textAlign='center'>
          {etapa === 'email'
            ? 'Informe o e-mail da sua conta. Vamos enviar um código de 6 dígitos.'
            : etapa === 'codigo'
              ? `Se ${email.trim()} estiver cadastrado, o código chega em instantes. Ele vale por 15 minutos.`
              : 'Pronto! Agora entre com a sua nova senha.'}
        </Text>
      </Flex>

      {etapa === 'email' && (
        <Flex as='form' onSubmit={pedirCodigo} direction='column' gap='1rem' mt='2.8rem' w='100%' maxWidth='38rem'>
          <Rotulo>E-mail</Rotulo>
          <input
            type='email'
            required
            autoComplete='email'
            value={email}
            onChange={event => setEmail(event.target.value)}
            placeholder='seuemail@exemplo.com'
            style={campo}
          />
          {erro && (
            <Text color='systemDanger' fontSize='1.3rem' role='alert'>
              {erro}
            </Text>
          )}
          <button type='submit' disabled={enviando} style={botao}>
            {enviando ? 'Enviando...' : 'Enviar código'}
          </button>
        </Flex>
      )}

      {etapa === 'codigo' && (
        <Flex as='form' onSubmit={redefinir} direction='column' gap='1rem' mt='2.8rem' w='100%' maxWidth='38rem'>
          <Rotulo>Código</Rotulo>
          <input
            required
            inputMode='numeric'
            autoComplete='one-time-code'
            pattern='\d{6}'
            maxLength={6}
            value={codigo}
            onChange={event => setCodigo(event.target.value.replace(/\D/g, ''))}
            placeholder='000000'
            style={{ ...campo, letterSpacing: '0.4rem' }}
          />
          <Rotulo>Nova senha</Rotulo>
          <input
            type='password'
            required
            autoComplete='new-password'
            value={senha}
            onChange={event => setSenha(event.target.value)}
            placeholder='Sua nova senha'
            style={campo}
          />
          <Flex direction='column' gap='0.2rem' aria-live='polite'>
            {regras.map(regra => (
              <Text key={regra.texto} fontSize='1.2rem' color={regra.ok(senha) ? 'systemSafe' : 'blueSlate'}>
                {regra.ok(senha) ? '✓' : '•'} {regra.texto}
              </Text>
            ))}
          </Flex>
          {erro && (
            <Text color='systemDanger' fontSize='1.3rem' role='alert'>
              {erro}
            </Text>
          )}
          <button type='submit' disabled={enviando} style={botao}>
            {enviando ? 'Salvando...' : 'Salvar nova senha'}
          </button>
          <button type='button' onClick={() => setEtapa('email')} style={link}>
            Não recebeu? Enviar de novo
          </button>
        </Flex>
      )}

      {etapa === 'pronto' && (
        <Flex direction='column' mt='2.8rem' w='100%' maxWidth='38rem'>
          <button type='button' onClick={() => router.push('/login')} style={botao}>
            Ir para o login
          </button>
        </Flex>
      )}

      {etapa !== 'pronto' && (
        <button type='button' onClick={() => router.push('/login')} style={{ ...link, marginTop: '1.6rem' }}>
          Voltar para o login
        </button>
      )}
    </Flex>
  )
}

export default RecuperarSenha
