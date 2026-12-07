import { Text } from '@nexpy/design-system'
import { useEffect, useState } from 'react'

import { getStatusCadastro } from '@/services/api'

// Só aparece quando o cadastro não está aprovado; o back bloqueia as confirmações nesses casos.
const avisos: Record<string, { titulo: string; texto: string; cor: string; fundo: string }> = {
  SUSPENSO: {
    titulo: 'Cadastro suspenso',
    texto: 'Você não pode confirmar novas viagens por enquanto. Procure a operação do UniBus para saber o motivo.',
    cor: '#B45309',
    fundo: '#FFF7ED',
  },
  ENCERRADO: {
    titulo: 'Cadastro encerrado',
    texto: 'O app está disponível só para consulta. Procure a operação do UniBus se precisar reabrir o cadastro.',
    cor: '#BE123C',
    fundo: '#FFF1F2',
  },
  PENDENTE: {
    titulo: 'Cadastro em análise',
    texto: 'Você poderá confirmar viagens assim que a operação aprovar seu cadastro.',
    cor: '#1D4ED8',
    fundo: '#EFF6FF',
  },
  REJEITADO: {
    titulo: 'Cadastro não aprovado',
    texto: 'Procure a operação do UniBus para revisar seus dados.',
    cor: '#BE123C',
    fundo: '#FFF1F2',
  },
}

const AvisoCadastro = () => {
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => {
    getStatusCadastro().then(setStatus).catch(() => setStatus(null))
  }, [])

  const aviso = status ? avisos[status] : undefined
  if (!aviso) return null
  return (
    <div
      role='status'
      style={{
        background: aviso.fundo,
        border: `1px solid ${aviso.cor}33`,
        borderLeft: `4px solid ${aviso.cor}`,
        borderRadius: '1.2rem',
        padding: '1.2rem 1.4rem',
      }}
    >
      <Text fontSize='1.4rem' fontWeight='bold' style={{ color: aviso.cor }}>
        {aviso.titulo}
      </Text>
      <Text fontSize='1.25rem' color='blueSlate' mt='0.3rem'>
        {aviso.texto}
      </Text>
    </div>
  )
}

export default AvisoCadastro
