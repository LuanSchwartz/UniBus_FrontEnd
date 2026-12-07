import { Flex, Text } from '@nexpy/design-system'

import Image from 'next/image'
import { useState } from 'react'
import iconNoticeSafe from '../../../icons/iconnoticesafe.svg'
import iconNoticeWarnig from '../../../icons/iconnoticewarning.svg'
import iconNoticeDanger from '../../../icons/iconnoticedanger.svg'

export type NoticesStatus = 'safe' | 'warning' | 'danger'

const statusConfiguration = {
  safe: {
    backgroundColor: 'aliceBlue',
    backgroundColorCicle: 'aliceBlue2',
    icon: iconNoticeSafe,
  },
  warning: {
    backgroundColor: 'ivoryMist',
    backgroundColorCicle: 'ochre',
    icon: iconNoticeWarnig,
  },
  danger: {
    backgroundColor: 'snow',
    backgroundColorCicle: 'snow2',
    icon: iconNoticeDanger,
  },
}

export type NoticesCardProps = {
  status: NoticesStatus
  mensageTitle?: string
  date: string
  hours: string
  mensageDescription?: string
}

const NoticesCard = ({
  status,
  mensageTitle,
  date,
  hours,
  mensageDescription,
}: NoticesCardProps) => {
  const visual = statusConfiguration[status]
  const [aberto, setAberto] = useState(false)
  // Texto longo começa em 3 linhas; o estudante abre se quiser ler tudo.
  const longo = (mensageDescription?.length ?? 0) > 140

  return (
    <Flex
      direction='row'
      bg={visual.backgroundColor}
      borderWidth='1px'
      borderStyle='solid'
      borderColor={visual.backgroundColorCicle}
      p='1.5rem'
      borderRadius='1rem'
      gap='1.2rem'
      alignItems='flex-start'
    >
      <Flex
        bg={visual.backgroundColorCicle}
        w='4rem'
        minWidth='4rem'
        h='4rem'
        borderRadius='50%'
        alignItems='center'
        justifyContent='center'
      >
        <Image src={visual.icon} alt='' width={16} height={16} />
      </Flex>
      <Flex direction='column' gap='0.8rem' flex={1} minWidth={0}>
        <Flex direction='column' gap='0.2rem'>
          <Text fontWeight='bold' lineHeight='1.3'>{mensageTitle}</Text>
          <Text color='coolSteal' fontSize='1.2rem'>
            {date} • {hours}
          </Text>
        </Flex>
        <Text
          color='blueSlate'
          fontSize='1.4rem'
          lineHeight='1.5'
          style={{
            whiteSpace: 'pre-line',
            ...(longo && !aberto
              ? { display: '-webkit-box', overflow: 'hidden', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3 }
              : {}),
          }}
        >
          {mensageDescription}
        </Text>
        {longo && (
          <button
            type='button'
            onClick={() => setAberto(valor => !valor)}
            aria-expanded={aberto}
            style={{ alignSelf: 'flex-start', background: 'transparent', border: 'none', color: '#2F5FD8',
              cursor: 'pointer', fontSize: '1.3rem', fontWeight: 700, padding: 0 }}
          >
            {aberto ? 'Mostrar menos' : 'Ler mais'}
          </button>
        )}
      </Flex>
    </Flex>
  )
}

export default NoticesCard
