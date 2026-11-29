import logo from '../../icons/logo.svg'

import { type Recarga, formatarData, formatarHora, formatarMoeda } from './carteiraService'

type Titular = { nome: string; email: string }

const AZUL: [number, number, number] = [19, 42, 77]
const CINZA: [number, number, number] = [100, 116, 139]
const VERDE: [number, number, number] = [5, 150, 105]

const quando = (iso: string) => `${formatarData(iso)} às ${formatarHora(iso)}`

// O jsPDF não aceita SVG: desenha o logo num canvas e devolve um JPEG (PNG deixaria o PDF com ~1,7 MB).
// Sem navegador (ou se falhar), segue sem logo.
const logoPng = async () => {
  try {
    const imagem = new Image()
    imagem.src = logo.src
    await imagem.decode()
    const canvas = document.createElement('canvas')
    canvas.width = logo.width * 3
    canvas.height = logo.height * 3
    const contexto = canvas.getContext('2d')
    if (!contexto) return null
    contexto.fillStyle = '#FFFFFF'
    contexto.fillRect(0, 0, canvas.width, canvas.height)
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height)
    return { dados: canvas.toDataURL('image/jpeg', 0.9), proporcao: logo.height / logo.width }
  } catch {
    return null
  }
}

// Gera e baixa o comprovante de um depósito aprovado. A biblioteca só é carregada quando o aluno pede o PDF.
export const baixarComprovantePdf = async (recarga: Recarga, titular: Titular) => {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', compress: true })
  const largura = pdf.internal.pageSize.getWidth()
  const margem = 14
  let y = 0

  // Cabeçalho: logo à esquerda, título à direita e uma linha azul embaixo.
  const marca = await logoPng()
  const alturaLogo = 20
  if (marca) pdf.addImage(marca.dados, 'JPEG', margem, 8, alturaLogo / marca.proporcao, alturaLogo)
  else {
    pdf.setTextColor(...AZUL)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(20)
    pdf.text('UniBus', margem, 20)
  }
  pdf.setTextColor(...AZUL)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(12)
  pdf.text('Comprovante de depósito', largura - margem, 16, { align: 'right' })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(...CINZA)
  pdf.text('Carteira UniBus', largura - margem, 22, { align: 'right' })
  pdf.setDrawColor(40, 116, 232)
  pdf.setLineWidth(0.8)
  pdf.line(margem, 32, largura - margem, 32)
  pdf.setLineWidth(0.2)

  y = 44
  pdf.setTextColor(...VERDE)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.text('Depósito aprovado', margem, y)
  y += 10
  pdf.setTextColor(...AZUL)
  pdf.setFontSize(26)
  pdf.text(formatarMoeda(recarga.valor), margem, y)

  const forma =
    recarga.formaPagamento === 'DINHEIRO'
      ? 'Dinheiro na secretaria'
      : recarga.pagamento
        ? 'Pix (confirmado automaticamente)'
        : 'Pix (conferido pela secretaria)'
  const linhas: [string, string][] = [
    ['Titular', titular.nome],
    ['E-mail', titular.email],
    ['Forma de pagamento', forma],
    ['Solicitado em', quando(recarga.criadoEm)],
    ...(recarga.analisadaEm ? ([['Aprovado em', quando(recarga.analisadaEm)]] as [string, string][]) : []),
    ['ID do depósito', recarga.id],
    ...(recarga.identificadorPagamento ? ([['ID do pagamento', recarga.identificadorPagamento]] as [string, string][]) : []),
  ]

  y += 12
  pdf.setDrawColor(226, 232, 240)
  pdf.line(margem, y, largura - margem, y)
  y += 8
  pdf.setFontSize(9)
  for (const [rotulo, valor] of linhas) {
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(...CINZA)
    pdf.text(rotulo, margem, y)
    pdf.setFont('helvetica', 'bold')
    pdf.setTextColor(...AZUL)
    // Valores longos (IDs) quebram em linhas, alinhados à direita.
    const partes = pdf.splitTextToSize(valor, largura - margem * 2 - 38) as string[]
    partes.forEach((parte, i) => pdf.text(parte, largura - margem, y + i * 4.5, { align: 'right' }))
    y += 8 + (partes.length - 1) * 4.5
  }

  y += 2
  pdf.line(margem, y, largura - margem, y)
  y += 8
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8)
  pdf.setTextColor(...CINZA)
  const agora = new Date().toISOString()
  const rodape = pdf.splitTextToSize(
    `Emitido em ${quando(agora)} pelo aplicativo UniBus. Comprova o crédito na carteira UniBus; ` +
      'não substitui o comprovante emitido pelo seu banco.',
    largura - margem * 2,
  ) as string[]
  pdf.text(rodape, margem, y)

  pdf.save(`comprovante-unibus-${recarga.criadoEm.slice(0, 10)}-${recarga.id.slice(0, 8)}.pdf`)
}
