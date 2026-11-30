import { fetchRenderData, registerDownload } from '@/services/api/certificateAdminService'

import {
  certificateFileName,
  certificateToPngBlob,
  downloadBlob,
  renderCertificateToCanvas,
} from './renderCertificate'
import { type RenderData, type RenderGroup } from './types'

export const renderDataToBlob = (data: RenderData) =>
  certificateToPngBlob(data.certificate.elements, data.certificate.size, data.values)

// Con varios certificados en el mismo evento (uno por trabajo) el nombre del
// archivo lleva el número del trabajo para no pisarse
const personLabel = (values: Record<string, string>) =>
  [values.fullName, values.workNumber && `Trabajo ${values.workNumber}`].filter(Boolean).join(' - ')

// Genera el PNG del certificado de un asistente y lo descarga.
// `count` registra la descarga (solo en la consulta pública).
export async function downloadAttendeeCertificate(
  attendeeIdOrData: string | RenderData,
  { count }: { count: boolean },
) {
  const data =
    typeof attendeeIdOrData === 'string'
      ? await fetchRenderData(attendeeIdOrData)
      : attendeeIdOrData
  const blob = await renderDataToBlob(data)
  downloadBlob(blob, certificateFileName(data.event?.name, personLabel(data.values)))
  if (count) {
    // Si falla el contador no se bloquea la descarga
    await registerDownload(data.attendee._id).catch(() => null)
  }
  return data
}

// Todos los certificados de la persona en un solo PDF, una página por certificado
export async function downloadGroupPdf(
  group: RenderGroup,
  { count, onProgress }: { count: boolean; onProgress?: (done: number) => void },
) {
  const { jsPDF } = await import('jspdf')
  const canvas = document.createElement('canvas')
  let pdf: InstanceType<typeof jsPDF> | null = null
  try {
    for (const [index, item] of group.items.entries()) {
      await renderCertificateToCanvas(
        canvas,
        group.certificate.elements,
        group.certificate.size,
        item.values,
      )
      const format = [canvas.width, canvas.height]
      const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait'
      if (!pdf) {
        pdf = new jsPDF({ orientation, unit: 'px', hotfixes: ['px_scaling'], format })
      } else {
        pdf.addPage(format, orientation)
      }
      pdf.addImage(
        canvas.toDataURL('image/jpeg', 0.9),
        'JPEG',
        0,
        0,
        pdf.internal.pageSize.getWidth(),
        pdf.internal.pageSize.getHeight(),
      )
      onProgress?.(index + 1)
    }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
  if (!pdf) return
  const name = certificateFileName(group.event?.name, group.member?.properties.fullName).replace(
    /\.png$/,
    '.pdf',
  )
  downloadBlob(pdf.output('blob'), name)
  if (count) {
    await Promise.all(
      group.items.map((item) => registerDownload(item.attendee._id).catch(() => null)),
    )
  }
}
