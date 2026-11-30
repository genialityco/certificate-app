import { useEffect, useState } from 'react'

import { Badge, Button, Card, Group, Image, Loader, Stack, Text } from '@mantine/core'
import { IconDownload, IconEye, IconFileTypePdf } from '@tabler/icons-react'

import { downloadAttendeeCertificate, downloadGroupPdf } from '@/features/certificates/download'
import { renderCertificateToCanvas } from '@/features/certificates/renderCertificate'
import { groupItemData, type RenderGroup } from '@/features/certificates/types'
import notification from '@/utils/notification'

const shadow = { boxShadow: '0 10px 30px rgba(0,0,0,0.15)' }

async function renderPreview(group: RenderGroup, index: number) {
  const canvas = document.createElement('canvas')
  try {
    await renderCertificateToCanvas(
      canvas,
      group.certificate.elements,
      group.certificate.size,
      group.items[index].values,
    )
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

// Muestra los certificados de una persona en un evento. Con uno solo se ve
// como siempre; con varios (uno por trabajo) se listan con su título.
function CertificateGroupView({ group, count }: { group: RenderGroup; count: boolean }) {
  if (group.items.length === 1) return <SingleCertificate group={group} count={count} />
  return <CertificateList group={group} count={count} />
}

function SingleCertificate({ group, count }: { group: RenderGroup; count: boolean }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    setPreview(null)
    renderPreview(group, 0).then(setPreview)
  }, [group])

  const download = async () => {
    setDownloading(true)
    try {
      await downloadAttendeeCertificate(groupItemData(group, 0), { count })
    } catch {
      notification.error({ message: 'No se pudo descargar el certificado' })
    } finally {
      setDownloading(false)
    }
  }

  if (!preview) return <Loader color="brand" size="lg" />
  return (
    <>
      <Button
        color="brand"
        size="md"
        leftSection={<IconDownload size={18} />}
        onClick={download}
        loading={downloading}
      >
        Descargar certificado
      </Button>
      <Image src={preview} alt="Certificado" maw={1000} w="100%" radius="md" style={shadow} />
    </>
  )
}

function CertificateList({ group, count }: { group: RenderGroup; count: boolean }) {
  const [progress, setProgress] = useState<number | null>(null)

  const downloadAll = async () => {
    setProgress(0)
    try {
      await downloadGroupPdf(group, { count, onProgress: setProgress })
    } catch {
      notification.error({ message: 'No se pudieron descargar los certificados' })
    } finally {
      setProgress(null)
    }
  }

  return (
    <Stack gap="md" w="100%" maw={1000} align="center">
      <Text ta="center">
        Tienes <b>{group.items.length} certificados</b> en este evento, uno por cada trabajo.
      </Text>
      <Button
        color="brand"
        size="md"
        leftSection={<IconFileTypePdf size={18} />}
        onClick={downloadAll}
        loading={progress !== null}
      >
        Descargar todos en PDF
      </Button>
      {progress !== null && (
        <Text size="sm" c="dimmed">
          Generando {progress} de {group.items.length}…
        </Text>
      )}
      {group.items.map((item, index) => (
        <CertificateCard
          key={item.attendee._id}
          group={group}
          index={index}
          count={count}
          initiallyOpen={index === 0}
        />
      ))}
    </Stack>
  )
}

function CertificateCard({
  group,
  index,
  count,
  initiallyOpen,
}: {
  group: RenderGroup
  index: number
  count: boolean
  initiallyOpen: boolean
}) {
  const { values } = group.items[index]
  const [open, setOpen] = useState(initiallyOpen)
  const [preview, setPreview] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (open && !preview) renderPreview(group, index).then(setPreview)
  }, [open, preview, group, index])

  const download = async () => {
    setDownloading(true)
    try {
      await downloadAttendeeCertificate(groupItemData(group, index), { count })
    } catch {
      notification.error({ message: 'No se pudo descargar el certificado' })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Card withBorder radius="md" padding="md" w="100%">
      <Stack gap="xs">
        <Group gap="xs">
          {values.workNumber && <Badge variant="light">Trabajo {values.workNumber}</Badge>}
          {values.workArea && (
            <Badge variant="light" color="gray">
              {values.workArea}
            </Badge>
          )}
          {values.workPlace && <Badge color="yellow">{values.workPlace}</Badge>}
        </Group>
        <Text fw={600}>{values.workTitle || `Certificado ${index + 1}`}</Text>
        <Group gap="xs">
          <Button
            size="xs"
            color="brand"
            leftSection={<IconDownload size={14} />}
            onClick={download}
            loading={downloading}
          >
            Descargar
          </Button>
          {!open && (
            <Button
              size="xs"
              variant="default"
              leftSection={<IconEye size={14} />}
              onClick={() => setOpen(true)}
            >
              Ver certificado
            </Button>
          )}
        </Group>
        {open &&
          (preview ? (
            <Image src={preview} alt="Certificado" w="100%" radius="md" style={shadow} />
          ) : (
            <Loader color="brand" size="sm" />
          ))}
      </Stack>
    </Card>
  )
}

export { CertificateGroupView }
