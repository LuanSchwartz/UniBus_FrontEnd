import { Flex, Text } from '@nexpy/design-system'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { type ChangeEvent, type ReactNode, useEffect, useRef, useState } from 'react'

import {
  FOTO_MAX_BYTES,
  type Usuario,
  enviarFotoPerfil,
  getFotoPerfil,
  getUsuario,
  perfilLabel,
  removerFotoPerfil,
} from '@/services/api'

import iconArrowRight from '../../../icons/iconarrow.svg'
import iconPerson from '../../../icons/iconPerson.svg'
import iconeNotificacao from '../../../icons/iconeNotificacao.svg'
import iconeMInhasPreferencias from '../../../icons/iconeMInhasPreferencias.svg'
import iconeMetodosDePagamento from '../../../icons/iconeMetodosDePagamento.svg'
import iconeDuvida from '../../../icons/iconeDuvida.svg'
import iconeTermosDeUso from '../../../icons/iconeTermosDeUso.svg'
import iconePoliticaDePrivacidade from '../../../icons/iconePoliticaDePrivacidade.svg'
import iconeSair from '../../../icons/iconeSair.svg'
import foto_perfil from '../../../icons/foto_perfil.png'

type ProfileOption = {
  title: string
  description: string
  icon: ReactNode
  iconBackground: string
  danger?: boolean
  href?: string
}

// Preferências de viagem, pagamento e notificações são da rotina do estudante.
const SO_ESTUDANTE = ['/notificacoes', '/minhas_preferencias', '/metodos_de_pagamento']

const profileOptions: ProfileOption[] = [
  {
    title: 'Meus dados',
    description: 'Visualize e edite suas informações pessoais',
    icon: <Image src={iconPerson} alt='Ícone de usuário' width={16} height={16} />,
    iconBackground: '#E7F0FF',
    href: '/meus_dados',
  },
  {
    title: 'Notificações',
    description: 'Configure seus alertas e lembretes',
    icon: (
      <Image src={iconeNotificacao} alt='Ícone de notificações' width={16} height={16} />
    ),
    iconBackground: '#DDF8EE',
    href: '/notificacoes',
  },
  {
    title: 'Minhas preferências',
    description: 'Defina cidades, horários e rotas favoritas',
    icon: (
      <Image
        src={iconeMInhasPreferencias}
        alt='Ícone de preferências'
        width={16}
        height={16}
      />
    ),
    iconBackground: '#FFF0DE',
    href: '/minhas_preferencias',
  },
  {
    title: 'Formas de pagamento',
    description: 'Veja como colocar saldo na carteira',
    icon: (
      <Image
        src={iconeMetodosDePagamento}
        alt='Ícone de métodos de pagamento'
        width={16}
        height={16}
      />
    ),
    iconBackground: '#F1E8FF',
    href: '/metodos_de_pagamento',
  },
  {
    title: 'Ajuda',
    description: 'Dúvidas frequentes e suporte',
    icon: <Image src={iconeDuvida} alt='Ícone de duvidas' width={16} height={16} />,
    iconBackground: '#E6F3FF',
    href: '/ajuda',
  },
  {
    title: 'Termos de uso',
    description: 'Leia nossos termos e condições',
    icon: (
      <Image src={iconeTermosDeUso} alt='Ícone de termos de uso' width={16} height={16} />
    ),
    iconBackground: '#EEF2F7',
    href: '/termos_de_uso',
  },
  {
    title: 'Política de privacidade',
    description: 'Conheça como seus dados são protegidos',
    icon: (
      <Image
        src={iconePoliticaDePrivacidade}
        alt='Ícone de política de privacidade'
        width={16}
        height={16}
      />
    ),
    iconBackground: '#EEF2F7',
    href: '/politica_de_privacidade',
  },
  {
    title: 'Sair da conta',
    description: 'Encerre sua sessão no aplicativo',
    icon: <Image src={iconeSair} alt='Ícone de sair da conta' width={16} height={16} />,
    iconBackground: '#FEE2E2',
    danger: true,
    href: '/sair_conta',
  },
]

const Perfil = () => {
  const router = useRouter()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [foto, setFoto] = useState<string | null>(null)
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const [mensagemFoto, setMensagemFoto] = useState<{ erro: boolean; texto: string } | null>(null)
  const seletorFoto = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getUsuario()
      .then(dados => {
        setUsuario(dados)
        if (dados.fotoUrl) getFotoPerfil().then(setFoto).catch(() => undefined)
      })
      .catch(() => undefined)
  }, [])

  // Libera a imagem anterior da memória quando a foto muda.
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto) }, [foto])

  const trocarFoto = async (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo) return
    if (!['image/jpeg', 'image/png'].includes(arquivo.type)) {
      setMensagemFoto({ erro: true, texto: 'Escolha uma foto JPG ou PNG.' })
      return
    }
    if (arquivo.size > FOTO_MAX_BYTES) {
      setMensagemFoto({ erro: true, texto: 'A foto deve ter no máximo 5 MB.' })
      return
    }
    setEnviandoFoto(true)
    setMensagemFoto(null)
    try {
      await enviarFotoPerfil(arquivo)
      setFoto(await getFotoPerfil())
      setMensagemFoto({ erro: false, texto: 'Foto atualizada.' })
    } catch (error) {
      setMensagemFoto({ erro: true, texto: (error as Error).message })
    } finally {
      setEnviandoFoto(false)
    }
  }

  const removerFoto = async () => {
    setEnviandoFoto(true)
    setMensagemFoto(null)
    try {
      await removerFotoPerfil()
      setFoto(null)
      setMensagemFoto({ erro: false, texto: 'Foto removida.' })
    } catch (error) {
      setMensagemFoto({ erro: true, texto: (error as Error).message })
    } finally {
      setEnviandoFoto(false)
    }
  }

  return (
    <Flex direction='column' bg='grey200' minHeight='100vh' pb='8rem'>
      <Flex bg='systemWhite' direction='column' gap='1rem' p='3.5rem 3.5rem 0 3.5rem'>
        <Text fontSize='3.4rem' fontWeight='bold'>
          Perfil
        </Text>

        <Flex direction='column' alignItems='center' gap='0.6rem' mt='2.5rem'>
          <button
            type='button'
            aria-label={foto ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
            disabled={enviandoFoto}
            onClick={() => seletorFoto.current?.click()}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: enviandoFoto ? 'wait' : 'pointer',
              padding: 0,
              position: 'relative',
            }}
          >
            <Flex
              w='8rem'
              h='8rem'
              minWidth='8rem'
              minHeight='8rem'
              borderRadius='50%'
              alignItems='center'
              justifyContent='center'
              bg='grey100'
              style={{ opacity: enviandoFoto ? 0.5 : 1, overflow: 'hidden' }}
            >
              {/* A foto vem como blob local; o otimizador de imagens do Next não se aplica. */}
              {foto ? (
                <img src={foto} alt='Sua foto de perfil' style={{ height: '100%', objectFit: 'cover', width: '100%' }} />
              ) : (
                <Image
                  src={foto_perfil}
                  alt='Imagem do perfil'
                  width={80}
                  height={80}
                  loading='eager'
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </Flex>
            <span
              aria-hidden
              style={{
                alignItems: 'center',
                background: '#2563EB',
                border: '2px solid #FFFFFF',
                borderRadius: '50%',
                bottom: 0,
                color: '#FFFFFF',
                display: 'flex',
                fontSize: '1.3rem',
                height: '2.6rem',
                justifyContent: 'center',
                position: 'absolute',
                right: 0,
                width: '2.6rem',
              }}
            >
              ✎
            </span>
          </button>
          <input
            ref={seletorFoto}
            type='file'
            accept='image/jpeg,image/png'
            onChange={trocarFoto}
            style={{ display: 'none' }}
          />
          <Flex gap='1.2rem' alignItems='center'>
            <button
              type='button'
              disabled={enviandoFoto}
              onClick={() => seletorFoto.current?.click()}
              style={{ background: 'transparent', border: 'none', color: '#2563EB', cursor: 'pointer', fontSize: '1.2rem', fontWeight: 'bold', padding: 0 }}
            >
              {enviandoFoto ? 'Enviando...' : foto ? 'Trocar foto' : 'Adicionar foto'}
            </button>
            {foto && !enviandoFoto && (
              <button
                type='button'
                onClick={removerFoto}
                style={{ background: 'transparent', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '1.2rem', padding: 0 }}
              >
                Remover
              </button>
            )}
          </Flex>
          {mensagemFoto && (
            <Text
              role={mensagemFoto.erro ? 'alert' : 'status'}
              color={mensagemFoto.erro ? 'systemDanger' : 'systemSafe'}
              variant='caption'
            >
              {mensagemFoto.texto}
            </Text>
          )}
          <Text color='blueSlate'>{usuario ? perfilLabel[usuario.perfil] : ''}</Text>
          <Text fontSize='2rem' fontWeight='bold' color='prussianBlue'>
            {usuario?.nome}
          </Text>
        </Flex>
      </Flex>

      <Flex direction='column' gap='1rem' p='2rem'>
        {profileOptions.filter(option => usuario?.perfil !== 'MOTORISTA' || !SO_ESTUDANTE.includes(option.href ?? '')).map(option => (
          <button
            key={option.title}
            type='button'
            onClick={() => option.href && router.push(option.href)}
            style={{
              alignItems: 'center',
              background: option.danger ? '#FFF5F5' : '#FFFFFF',
              border: option.danger ? '1px solid #FECACA' : 'none',
              borderRadius: '1.4rem',
              boxShadow: option.danger ? 'none' : '0 3px 12px rgba(21, 28, 42, 0.05)',
              cursor: 'pointer',
              display: 'flex',
              gap: '1.2rem',
              padding: '1.2rem',
              textAlign: 'left',
              width: '100%',
            }}
          >
            <Flex
              w='3.6rem'
              h='3.6rem'
              minWidth='3.6rem'
              borderRadius='1rem'
              alignItems='center'
              justifyContent='center'
              style={{ backgroundColor: option.iconBackground }}
            >
              {option.icon}
            </Flex>

            <Flex direction='column' flex={1} gap='0.2rem'>
              <Text
                color={option.danger ? 'systemDanger' : 'prussianBlue'}
                fontWeight='bold'
              >
                {option.title}
              </Text>
              <Text color='blueSlate' variant='caption'>
                {option.description}
              </Text>
            </Flex>

            <Image
              src={iconArrowRight}
              alt=''
              width={18}
              height={18}
              style={
                option.danger
                  ? { filter: 'sepia(1) saturate(8) hue-rotate(315deg)' }
                  : undefined
              }
            />
          </button>
        ))}
      </Flex>
    </Flex>
  )
}

export default Perfil
