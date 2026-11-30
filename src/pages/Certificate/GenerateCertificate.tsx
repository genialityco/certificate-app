import { FC, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { Alert, Loader, Stack, Text, Title } from '@mantine/core'

import { CertificateGroupView } from '@/features/certificates/CertificateGroupView'
import { type RenderGroup } from '@/features/certificates/types'
import { fetchLegacyRenderGroup } from '@/services/api/certificateAdminService'
import { palette } from '@/styles/palette'

// Enlace que usa la app: /certificate/:eventId (o certificateId)/:userId (o memberId)
// Si la persona tiene varios certificados en el evento (uno por trabajo) se listan todos.
const GenerateCertificate: FC = (): JSX.Element => {
  const { certificateId, attendeeId } = useParams()
  const [group, setGroup] = useState<RenderGroup | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!certificateId || !attendeeId) return
    fetchLegacyRenderGroup(certificateId, attendeeId)
      .then(setGroup)
      .catch((err) =>
        setError(err?.response?.data?.message || 'No se encontró el certificado para este usuario'),
      )
  }, [certificateId, attendeeId])

  return (
    <Stack
      align="center"
      gap="md"
      px={16}
      py={40}
      style={{
        width: '100vw',
        minHeight: '100vh',
        background: `linear-gradient(180deg, ${palette.primarySoft} 0%, ${palette.surface} 70%)`,
        color: palette.text,
      }}
    >
      <Title order={2}>Descarga tu certificado</Title>
      {group?.event?.name && <Text c="dimmed">{group.event.name}</Text>}
      {error && <Alert color="red">{error}</Alert>}
      {!error && !group && <Loader color="brand" size="lg" />}
      {group && <CertificateGroupView group={group} count />}
    </Stack>
  )
}

export { GenerateCertificate }
