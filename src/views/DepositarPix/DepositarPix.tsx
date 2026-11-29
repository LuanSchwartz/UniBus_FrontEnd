import { Flex, Text } from '@nexpy/design-system'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { QRCodeSVG } from 'qrcode.react'

import { getUsuario, limparCache } from '@/services/api'
import {
  PIX_CHAVE,
  type QrPix,
  RECARGA_MINIMA,
  STRIPE_CHAVE,
  consultarPixStripe,
  formatarHora,
  formatarMoeda,
  gerarPixStripe,
  normalizarValor,
  pixCopiaECola,
  retomarPixStripe,
  solicitarPixStripe,
  solicitarRecarga,
} from '@/services/carteiraService'

import icone_carteira from '../../../icons/icone_carteira.svg'

const amounts = [20, 50, 100, 200, 500] as const

const primaryButton = {
  alignItems: 'center',
  background: '#2874E8',
  border: 'none',
  borderRadius: '1rem',
  boxShadow: '0 4px 8px rgba(40, 116, 232, 0.35)',
  color: '#FFFFFF',
  cursor: 'pointer',
  display: 'flex',
  fontSize: '1.2rem',
  gap: '0.5rem',
  justifyContent: 'center',
  minHeight: '4.4rem',
  marginTop: '0.5rem',
} as const

const copyButton = {
  background: 'transparent',
  border: '1px solid #2874E8',
  borderRadius: '0.8rem',
  color: '#2874E8',
  cursor: 'pointer',
  fontSize: '1.1rem',
  fontWeight: 'bold',
  padding: '0.6rem 1rem',
  whiteSpace: 'nowrap',
} as const

const DepositarPix = () => {
  const router = useRouter()
  const [selectedAmount, setSelectedAmount] = useState<number | null>(20)
  const [customAmount, setCustomAmount] = useState('')
  const [amountError, setAmountError] = useState('')
  const [payment, setPayment] = useState<{ valor: string; chaveIdempotencia: string } | null>(null)
  const [copied, setCopied] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  // Pix pela Stripe: o saldo entra sozinho quando o banco confirma. Sem a chave da Stripe, ou com os
  // pagamentos desligados no back (503), a tela usa a recarga manual conferida pela secretaria.
  const [manual, setManual] = useState(!STRIPE_CHAVE)
  const [cpf, setCpf] = useState('')
  const [tentativa, setTentativa] = useState<{ valor: string; chave: string } | null>(null)
  const [pixStripe, setPixStripe] = useState<(QrPix & { recargaId: string; valor: string }) | null>(null)
  const [aguardando, setAguardando] = useState('')
  // Depósito em dinheiro (?forma=dinheiro): só escolhe o valor e cria o pedido para pagar na secretaria.
  const dinheiro = router.query.forma === 'dinheiro'
  // Recarga Pix já criada, aberta pelo histórico da carteira (?recarga=id).
  const recargaAberta = typeof router.query.recarga === 'string' ? router.query.recarga : ''
  const [retomar, setRetomar] = useState<{ recargaId: string; valor: string; segredo: string } | null>(null)
  const [situacaoRecarga, setSituacaoRecarga] = useState('')

  useEffect(() => {
    if (!recargaAberta) return
    let ativo = true
    void (async () => {
      try {
        const recarga = await consultarPixStripe(recargaAberta)
        if (!ativo) return
        if (recarga.status === 'APROVADA') {
          await router.replace({ pathname: '/deposito_realizado', query: { id: recarga.id } })
          return
        }
        if (recarga.status !== 'PENDENTE' || !recarga.segredoCliente) {
          setSituacaoRecarga(
            recarga.revisaoNecessaria
              ? 'Este pagamento precisa de uma conferência da secretaria.'
              : 'Este Pix expirou ou foi cancelado. Gere um novo depósito.',
          )
          return
        }
        const qr = await retomarPixStripe(recarga.segredoCliente)
        if (!ativo) return
        if (qr) setPixStripe({ ...qr, recargaId: recarga.id, valor: recarga.valor })
        else setRetomar({ recargaId: recarga.id, valor: recarga.valor, segredo: recarga.segredoCliente })
      } catch (error) {
        if (ativo) setSituacaoRecarga((error as Error).message)
      }
    })()
    return () => {
      ativo = false
    }
  }, [recargaAberta, router])

  // Pix criado mas sem QR ainda (ex.: o app fechou antes de gerar): gera o QR do mesmo pedido, sem criar outro.
  const gerarQrDaRecarga = async () => {
    if (!retomar) return
    const cpfNumeros = cpf.replace(/\D/g, '')
    if (cpfNumeros.length !== 11) {
      setAmountError('Informe seu CPF com 11 números. A Stripe exige o CPF de quem paga o Pix.')
      return
    }
    setAmountError('')
    setEnviando(true)
    try {
      const usuario = await getUsuario()
      const qr = await gerarPixStripe(retomar.segredo, { nome: usuario.nome, email: usuario.email, cpf: cpfNumeros })
      setPixStripe({ ...qr, recargaId: retomar.recargaId, valor: retomar.valor })
      setRetomar(null)
    } catch (error) {
      setAmountError((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  // Enquanto o Pix está na tela, pergunta ao back a cada 3 s se o banco já confirmou.
  useEffect(() => {
    if (!pixStripe) return
    const timer = setInterval(async () => {
      try {
        const recarga = await consultarPixStripe(pixStripe.recargaId)
        if (recarga.status === 'APROVADA') {
          clearInterval(timer)
          limparCache('carteira')
          await router.push({ pathname: '/deposito_realizado', query: { id: recarga.id } })
        } else if (recarga.status === 'CANCELADA' || recarga.status === 'REJEITADA') {
          clearInterval(timer)
          setAguardando('Este Pix expirou ou foi cancelado. Volte e gere um novo.')
        } else if (recarga.revisaoNecessaria) {
          clearInterval(timer)
          setAguardando('O pagamento precisa de uma conferência da secretaria. O saldo entra após a análise.')
        }
      } catch {
        // Falha momentânea: tenta de novo no próximo ciclo.
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [pixStripe, router])

  const gerarPix = async (valor: string) => {
    const cpfNumeros = cpf.replace(/\D/g, '')
    if (cpfNumeros.length !== 11) {
      setAmountError('Informe seu CPF com 11 números. A Stripe exige o CPF de quem paga o Pix.')
      return
    }
    // Mesma chave enquanto o valor não muda: repetir após erro não cria outra recarga.
    const chave = tentativa?.valor === valor ? tentativa.chave : crypto.randomUUID()
    setTentativa({ valor, chave })
    setErro('')
    setEnviando(true)
    try {
      const recarga = await solicitarPixStripe(valor, chave)
      if (recarga.status === 'APROVADA') {
        await router.push({ pathname: '/deposito_realizado', query: { id: recarga.id } })
        return
      }
      if (!recarga.segredoCliente) {
        throw new Error(
          recarga.revisaoNecessaria
            ? 'Este pagamento precisa de uma conferência da secretaria.'
            : 'Não há pagamento pendente para este pedido. Confira o histórico na carteira.',
        )
      }
      const usuario = await getUsuario()
      const qr = await gerarPixStripe(recarga.segredoCliente, {
        nome: usuario.nome,
        email: usuario.email,
        cpf: cpfNumeros,
      })
      setAguardando('')
      setPixStripe({ ...qr, recargaId: recarga.id, valor })
    } catch (error) {
      if ((error as { status?: number }).status === 503) {
        setManual(true)
        setPayment({ valor, chaveIdempotencia: crypto.randomUUID() })
        return
      }
      setAmountError((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const solicitarDinheiro = async (valor: string) => {
    // Mesma chave enquanto o valor não muda: repetir após erro não cria outro pedido.
    const chave = tentativa?.valor === valor ? tentativa.chave : crypto.randomUUID()
    setTentativa({ valor, chave })
    setEnviando(true)
    try {
      const recarga = await solicitarRecarga(valor, chave, 'DINHEIRO')
      await router.push({ pathname: '/deposito_realizado', query: { id: recarga.id } })
    } catch (error) {
      setAmountError((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const handleContinue = () => {
    const valor = normalizarValor(selectedAmount === null ? customAmount : String(selectedAmount))

    if (!valor) {
      setAmountError('Informe um valor válido, com até duas casas decimais. Ex.: 35,50')
      return
    }
    if (Number(valor) < RECARGA_MINIMA) {
      setAmountError(`O depósito mínimo é ${formatarMoeda(RECARGA_MINIMA)}.`)
      return
    }

    if (dinheiro) {
      void solicitarDinheiro(valor)
      return
    }
    if (!manual) {
      void gerarPix(valor)
      return
    }
    // Uma chave por pedido: se o envio falhar e o estudante tentar de novo, o back não duplica a recarga.
    setPayment({ valor, chaveIdempotencia: crypto.randomUUID() })
  }

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
    } catch {
      setCopied('')
    }
  }

  const handleConfirmPayment = async () => {
    if (!payment) return
    setErro('')
    setEnviando(true)
    try {
      const recarga = await solicitarRecarga(payment.valor, payment.chaveIdempotencia)
      await router.push({ pathname: '/deposito_realizado', query: { id: recarga.id } })
    } catch (error) {
      setErro((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const codigoPix = payment ? pixCopiaECola(payment.valor) : ''

  return (
    <Flex direction='column' bg='grey200' minHeight='100vh' pb='8rem'>
      <Flex
        bg='systemWhite'
        alignItems='center'
        justifyContent='center'
        p='2rem'
        position='relative'
      >
        <button
          aria-label={payment || pixStripe ? 'Voltar para a escolha do valor' : 'Voltar para a carteira'}
          onClick={() => {
            if (recargaAberta) router.push('/carteira')
            else if (pixStripe) setPixStripe(null)
            else if (payment) setPayment(null)
            else router.back()
          }}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#132A4D',
            cursor: 'pointer',
            fontSize: '2.6rem',
            left: '2rem',
            lineHeight: 1,
            padding: 0,
            position: 'absolute',
          }}
        >
          ←
        </button>
        <Text fontSize='2rem' fontWeight='bold' color='prussianBlue'>
          {dinheiro ? 'Depósito em dinheiro' : 'Depositar Dinheiro'}
        </Text>
      </Flex>

      {recargaAberta && !pixStripe && (
        <Flex direction='column' gap='1.6rem' p='2.2rem 2rem'>
          {!retomar ? (
            <Text color={situacaoRecarga ? 'systemDanger' : 'blueSlate'} textAlign='center' role='status'>
              {situacaoRecarga || 'Carregando o pagamento...'}
            </Text>
          ) : (
            <>
              <Flex direction='column' alignItems='center' gap='0.4rem'>
                <Text color='coolSteal'>Valor do depósito</Text>
                <Text color='prussianBlue' fontSize='2.8rem' fontWeight='bold'>
                  {formatarMoeda(retomar.valor)}
                </Text>
                <Text color='blueSlate' variant='caption' textAlign='center'>
                  O QR code deste depósito ainda não foi gerado. Informe o CPF para gerar.
                </Text>
              </Flex>
              <input
                type='text'
                inputMode='numeric'
                autoComplete='off'
                aria-label='CPF de quem vai pagar o Pix'
                value={cpf}
                onChange={event => {
                  setCpf(event.target.value)
                  setAmountError('')
                }}
                placeholder='000.000.000-00'
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '1.2rem',
                  color: '#132A4D',
                  fontSize: '1.3rem',
                  padding: '1rem',
                }}
              />
              {amountError && (
                <Text color='systemDanger' variant='caption' role='alert'>
                  {amountError}
                </Text>
              )}
              <button
                type='button'
                onClick={gerarQrDaRecarga}
                disabled={enviando}
                style={{ ...primaryButton, opacity: enviando ? 0.7 : 1 }}
              >
                <Image src={icone_carteira} alt='' width={16} height={16} />
                {enviando ? 'Gerando Pix...' : 'Gerar QR code'}
              </button>
            </>
          )}
        </Flex>
      )}

      {!payment && !pixStripe && !recargaAberta && (
        <Flex direction='column' gap='1.8rem' p='2.2rem 2rem'>
          <Flex direction='column' gap='0.5rem'>
            <Text color='prussianBlue' fontSize='1.5rem' fontWeight='bold'>
              Escolha o valor
            </Text>
            <Text color='coolSteal' fontSize='1.1rem'>
              Selecione um valor ou digite o montante desejado.
            </Text>
            <Flex flexWrap='wrap' gap='0.8rem' mt='0.2rem'>
              {amounts.map(amount => {
                const isSelected = selectedAmount === amount

                return (
                  <button
                    key={amount}
                    type='button'
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedAmount(amount)
                      setCustomAmount('')
                      setAmountError('')
                    }}
                    style={{
                      background: isSelected ? '#2874E8' : '#FFFFFF',
                      border: isSelected ? 'none' : '1px solid #CBD5E1',
                      borderRadius: '2rem',
                      boxShadow: isSelected ? '0 3px 6px rgba(40, 116, 232, 0.25)' : 'none',
                      color: isSelected ? '#FFFFFF' : '#334155',
                      cursor: 'pointer',
                      flex: '1 1 28%',
                      fontSize: '1.1rem',
                      fontWeight: 'bold',
                      minHeight: '3.2rem',
                      padding: '0.6rem 1rem',
                    }}
                  >
                    {formatarMoeda(amount)}
                  </button>
                )
              })}
              <button
                type='button'
                aria-pressed={selectedAmount === null}
                onClick={() => {
                  setSelectedAmount(null)
                  setAmountError('')
                }}
                style={{
                  background: selectedAmount === null ? '#2874E8' : '#FFFFFF',
                  border: selectedAmount === null ? 'none' : '1px solid #CBD5E1',
                  borderRadius: '2rem',
                  color: selectedAmount === null ? '#FFFFFF' : '#64748B',
                  cursor: 'pointer',
                  flex: '1 1 28%',
                  fontSize: '1.1rem',
                  minHeight: '3.2rem',
                  padding: '0.6rem 1rem',
                }}
              >
                Outro valor
              </button>
            </Flex>
          </Flex>

          <Flex
            alignItems='center'
            bg='systemWhite'
            borderColor={amountError ? 'systemDanger' : 'paleSlate'}
            borderRadius='1.2rem'
            borderStyle='solid'
            borderWidth='1px'
            justifyContent='space-between'
            mt='-0.4rem'
            p='1rem'
          >
            <Flex direction='column' flex={1} gap='0.2rem'>
              <Text color='coolSteal' fontSize='1rem'>
                Valor selecionado
              </Text>
              {selectedAmount === null ? (
                <input
                  type='text'
                  inputMode='decimal'
                  aria-label='Valor do depósito em reais'
                  value={customAmount}
                  onChange={event => {
                    setCustomAmount(event.target.value)
                    setAmountError('')
                  }}
                  placeholder='Digite o valor'
                  autoFocus
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#132A4D',
                    fontSize: '1.3rem',
                    fontWeight: 'bold',
                    outline: 'none',
                    padding: 0,
                    width: '100%',
                  }}
                />
              ) : (
                <Text color='prussianBlue' fontWeight='bold'>
                  {formatarMoeda(selectedAmount)}
                </Text>
              )}
            </Flex>
            <button
              type='button'
              aria-label='Limpar valor'
              onClick={() => {
                setSelectedAmount(null)
                setCustomAmount('')
              }}
              style={{
                alignItems: 'center',
                background: '#CBD5E1',
                border: 'none',
                borderRadius: '50%',
                color: '#FFFFFF',
                cursor: 'pointer',
                display: 'flex',
                fontSize: '1.2rem',
                height: '1.8rem',
                justifyContent: 'center',
                width: '1.8rem',
              }}
            >
              ×
            </button>
          </Flex>

          {dinheiro && (
            <Text color='blueSlate' variant='caption' lineHeight='1.4'>
              Depois de solicitar, compareça à secretaria e pague o valor em dinheiro. O saldo entra assim que o
              atendente confirmar o pagamento.
            </Text>
          )}

          {!manual && !dinheiro && (
            <Flex direction='column' gap='0.4rem'>
              <Text color='prussianBlue' fontWeight='bold'>
                CPF de quem vai pagar
              </Text>
              <input
                type='text'
                inputMode='numeric'
                autoComplete='off'
                aria-label='CPF de quem vai pagar o Pix'
                value={cpf}
                onChange={event => {
                  setCpf(event.target.value)
                  setAmountError('')
                }}
                placeholder='000.000.000-00'
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '1.2rem',
                  color: '#132A4D',
                  fontSize: '1.3rem',
                  padding: '1rem',
                }}
              />
              <Text color='coolSteal' fontSize='1rem'>
                Exigido pela Stripe para gerar o Pix. O saldo entra sozinho assim que o banco confirmar.
              </Text>
            </Flex>
          )}

          {amountError && (
            <Text color='systemDanger' variant='caption' role='alert' mt='-1rem'>
              {amountError}
            </Text>
          )}

          <button
            type='button'
            onClick={handleContinue}
            disabled={enviando}
            style={{ ...primaryButton, opacity: enviando ? 0.7 : 1 }}
          >
            <Image src={icone_carteira} alt='' width={16} height={16} />
            {enviando ? (dinheiro ? 'Enviando...' : 'Gerando Pix...') : dinheiro ? 'Solicitar depósito' : 'Continuar'}
          </button>
        </Flex>
      )}

      {pixStripe && (
        <Flex direction='column' gap='1.6rem' p='2.2rem 2rem'>
          <Flex direction='column' alignItems='center' gap='0.4rem'>
            <Text color='coolSteal'>Valor do depósito</Text>
            <Text color='prussianBlue' fontSize='2.8rem' fontWeight='bold'>
              {formatarMoeda(pixStripe.valor)}
            </Text>
            <Text color='blueSlate' variant='caption' textAlign='center'>
              Pague pelo app do seu banco lendo o QR code ou usando o Pix copia e cola.
            </Text>
          </Flex>

          <Flex
            alignSelf='center'
            bg='systemWhite'
            borderRadius='1.6rem'
            boxShadow='0 4px 12px rgba(21, 28, 42, 0.06)'
            p='1.6rem'
          >
            <QRCodeSVG value={pixStripe.codigo} size={200} title='QR code do Pix' />
          </Flex>

          <Flex
            alignItems='center'
            gap='1rem'
            justifyContent='space-between'
            bg='systemWhite'
            borderRadius='1.6rem'
            p='1.4rem'
          >
            <Flex direction='column' gap='0.2rem' minWidth={0}>
              <Text color='coolSteal' fontSize='1rem'>
                Pix copia e cola
              </Text>
              <Text color='blueSlate' fontSize='1rem' style={{ overflowWrap: 'anywhere' }}>
                {pixStripe.codigo}
              </Text>
            </Flex>
            <button type='button' onClick={() => copy('codigo', pixStripe.codigo)} style={copyButton}>
              {copied === 'codigo' ? 'Copiado!' : 'Copiar'}
            </button>
          </Flex>

          <Text color={aguardando ? 'systemDanger' : 'blueSlate'} textAlign='center' role='status'>
            {aguardando ||
              `Aguardando o pagamento...${
                pixStripe.expiraEm
                  ? ` Válido até ${formatarHora(new Date(pixStripe.expiraEm * 1000).toISOString())}.`
                  : ''
              } O saldo entra sozinho assim que o banco confirmar.`}
          </Text>

          <button type='button' onClick={() => router.push('/carteira')} style={primaryButton}>
            <Image src={icone_carteira} alt='' width={16} height={16} />
            Voltar para a carteira
          </button>
        </Flex>
      )}

      {payment && (
        <Flex direction='column' gap='1.6rem' p='2.2rem 2rem'>
          <Flex direction='column' alignItems='center' gap='0.4rem'>
            <Text color='coolSteal'>Valor do depósito</Text>
            <Text color='prussianBlue' fontSize='2.8rem' fontWeight='bold'>
              {formatarMoeda(payment.valor)}
            </Text>
            <Text color='blueSlate' variant='caption' textAlign='center'>
              Pague pelo app do seu banco lendo o QR code ou usando o Pix copia e cola.
            </Text>
          </Flex>

          <Flex
            alignSelf='center'
            bg='systemWhite'
            borderRadius='1.6rem'
            boxShadow='0 4px 12px rgba(21, 28, 42, 0.06)'
            p='1.6rem'
          >
            <QRCodeSVG value={codigoPix} size={200} title='QR code do Pix' />
          </Flex>

          <Flex direction='column' gap='0.8rem' bg='systemWhite' borderRadius='1.6rem' p='1.4rem'>
            <Flex alignItems='center' gap='1rem' justifyContent='space-between'>
              <Flex direction='column' gap='0.2rem' minWidth={0}>
                <Text color='coolSteal' fontSize='1rem'>
                  Chave Pix
                </Text>
                <Text color='prussianBlue' fontWeight='bold' style={{ overflowWrap: 'anywhere' }}>
                  {PIX_CHAVE}
                </Text>
              </Flex>
              <button type='button' onClick={() => copy('chave', PIX_CHAVE)} style={copyButton}>
                {copied === 'chave' ? 'Copiada!' : 'Copiar'}
              </button>
            </Flex>
            <Flex alignItems='center' gap='1rem' justifyContent='space-between'>
              <Flex direction='column' gap='0.2rem' minWidth={0}>
                <Text color='coolSteal' fontSize='1rem'>
                  Pix copia e cola
                </Text>
                <Text color='blueSlate' fontSize='1rem' style={{ overflowWrap: 'anywhere' }}>
                  {codigoPix}
                </Text>
              </Flex>
              <button type='button' onClick={() => copy('codigo', codigoPix)} style={copyButton}>
                {copied === 'codigo' ? 'Copiado!' : 'Copiar'}
              </button>
            </Flex>
          </Flex>

          <Text color='blueSlate' variant='caption' textAlign='center'>
            Depois de pagar, toque em &quot;Já fiz o Pix&quot;. A secretaria confere o pagamento e o
            saldo é liberado após a aprovação.
          </Text>

          {erro && (
            <Text color='systemDanger' textAlign='center' role='alert'>
              {erro}
            </Text>
          )}

          <button
            type='button'
            onClick={handleConfirmPayment}
            disabled={enviando}
            style={{ ...primaryButton, opacity: enviando ? 0.7 : 1 }}
          >
            <Image src={icone_carteira} alt='' width={16} height={16} />
            {enviando ? 'Enviando...' : 'Já fiz o Pix'}
          </button>
        </Flex>
      )}
    </Flex>
  )
}

export default DepositarPix
