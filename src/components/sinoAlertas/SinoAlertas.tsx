import Image from 'next/image'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

import { contarNaoLidas } from '@/services/alertasService'

import iconbell from '../../../icons/iconbell.svg'

// Sino do topo (fundo escuro): abre a central de notificações e mostra quantas não foram lidas.
const SinoAlertas = () => {
  const router = useRouter()
  const [naoLidas, setNaoLidas] = useState(0)

  // Confere a cada minuto, como o painel do motorista; ao voltar da central, a tela remonta e confere na hora.
  useEffect(() => {
    const conferir = () => contarNaoLidas().then(setNaoLidas).catch(() => undefined)
    void conferir()
    const intervalo = setInterval(conferir, 60_000)
    return () => clearInterval(intervalo)
  }, [])

  return (
    <button
      type='button'
      aria-label={naoLidas ? `Notificações, ${naoLidas} não lidas` : 'Notificações'}
      onClick={() => router.push('/alertas')}
      style={{
        alignItems: 'center',
        background: 'rgba(255, 255, 255, 0.12)',
        border: 'none',
        borderRadius: '50%',
        cursor: 'pointer',
        display: 'flex',
        height: '4rem',
        justifyContent: 'center',
        position: 'relative',
        width: '4rem',
      }}
    >
      <Image src={iconbell} alt='' width={18} height={18} style={{ filter: 'brightness(0) invert(1)' }} />
      {naoLidas > 0 && (
        <span
          aria-hidden
          style={{
            background: '#E91546',
            border: '2px solid #132A4D',
            borderRadius: '1rem',
            color: '#FFFFFF',
            fontSize: '1rem',
            fontWeight: 700,
            lineHeight: '1.6rem',
            minWidth: '1.8rem',
            padding: '0 0.4rem',
            position: 'absolute',
            right: '-0.2rem',
            textAlign: 'center',
            top: '-0.2rem',
          }}
        >
          {naoLidas > 9 ? '9+' : naoLidas}
        </span>
      )}
    </button>
  )
}

export default SinoAlertas
