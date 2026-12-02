import { A, Flex, Text } from '@nexpy/design-system'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

import { type Usuario, getUsuario, ultimoValor } from '@/services/api'

import iconHome from '../../../icons/iconhome.svg'
import iconHomeActive from '../../../icons/iconhome-active.svg'
import iconTicket from '../../../icons/iconticket.svg'
import iconTicketActive from '../../../icons/iconticket-active.svg'
import iconBell from '../../../icons/iconbellm.svg'
import iconBellActive from '../../../icons/iconbellm-active.svg'
import iconCard from '../../../icons/iconcard.svg'
import iconcardactive from '../../../icons/iconcardactive.svg'
import iconProfile from '../../../icons/iconprofile.svg'
import iconProfileActive from '../../../icons/iconprofile-active.svg'

const menuItems = [
  {
    label: 'Início',
    href: '/inicio',
    icon: iconHome,
    activeIcon: iconHomeActive,
  },
  {
    label: 'Viagens',
    href: '/viagens',
    icon: iconTicket,
    activeIcon: iconTicketActive,
  },
  {
    label: 'Avisos',
    href: '/avisos',
    icon: iconBell,
    activeIcon: iconBellActive,
  },
  {
    label: 'Carteira',
    href: '/carteira',
    icon: iconCard,
    activeIcon: iconcardactive,
  },
  {
    label: 'Perfil',
    href: '/perfil',
    icon: iconProfile,
    activeIcon: iconProfileActive,
  },
]

// Motorista não tem carteira nem reserva viagens: o início dele é o painel da escala.
const menuMotorista = [{ ...menuItems[0], href: '/motorista' }, menuItems[2], menuItems[4]]

const MenuCard = () => {
  const router = useRouter()
  const [motorista, setMotorista] = useState(false)

  useEffect(() => {
    void Promise.resolve().then(() => setMotorista(ultimoValor<Usuario>('usuario')?.perfil === 'MOTORISTA'))
    getUsuario().then(usuario => setMotorista(usuario.perfil === 'MOTORISTA')).catch(() => undefined)
  }, [])

  return (
    <Flex
      as='nav'
      position='fixed'
      bottom={0}
      left={0}
      right={0}
      zIndex={10}
      bg='systemWhite'
      p='1.2rem 2rem'
      justifyContent='space-around'
      boxShadow='0 -4px 20px rgba(15, 23, 42, 0.1)'
    >
      {(motorista ? menuMotorista : menuItems).map(item => {
        const isProfileSection =
          item.href === '/perfil' &&
          ['/perfil', '/meus_dados', '/notificacoes', '/minhas_preferencias', '/metodos_de_pagamento', '/adicionar_cartao', '/ajuda', '/termos_de_uso', '/politica_de_privacidade', '/sair_conta'].includes(router.pathname)
        const isTripSection =
          item.href === '/viagens' &&
          ['/detalhes_viagem'].includes(router.pathname)
        const isWalletSection =
          item.href === '/carteira' &&
          ['/depositar_dinheiro', '/depositar_pix', '/deposito_realizado'].includes(
            router.pathname,
          )
        // A central abre pelo sino do Início (aluno) ou do painel (motorista).
        const isHomeSection = ['/inicio', '/motorista'].includes(item.href) && router.pathname === '/alertas'
        const isActive =
          router.pathname === item.href || isProfileSection || isTripSection || isWalletSection || isHomeSection

        return (
          <A
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            style={{
              flex: 1,
              textDecoration: 'none',
            }}
            onClick={event => {
              event.preventDefault()
              router.push(item.href)
            }}
          >
            <Flex direction='column' alignItems='center' gap='0.5rem'>
              <Image
                src={isActive ? item.activeIcon : item.icon}
                alt=''
                width={24}
                height={24}
              />

              <Text
                variant='caption'
                color={isActive ? 'royalAzure' : 'blueSlate'}
                fontWeight={isActive ? 'bold' : 'normal'}
              >
                {item.label}
              </Text>
            </Flex>
          </A>
        )
      })}
    </Flex>
  )
}

export default MenuCard
