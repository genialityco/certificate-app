import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import {
  Alert,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  ColorInput,
  CopyButton,
  Grid,
  Group,
  Loader,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
  Tooltip,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import {
  IconAlertTriangle,
  IconChevronDown,
  IconDeviceFloppy,
  IconMailForward,
  IconPalette,
  IconSend,
  IconUsers,
} from '@tabler/icons-react'

import { AdminPage } from '@/features/admin/AdminLayout'
import { EventNameLink } from '@/features/admin/format'
import { EmailBlocksEditor, ImageUrlInput } from '@/features/certificates/email/EmailBlocksEditor'
import {
  certificateEmailError,
  emailCertificatesAutomatically,
  emailEventCertificates,
  renderCertificatePdf,
  useCertificateEmailBatch,
} from '@/features/certificates/email/sendCertificateEmail'
import { certificateSampleValues } from '@/features/certificates/fields'
import {
  type CertificateEmailConfig,
  type CertificateEmailSettings,
} from '@/features/certificates/types'
import {
  fetchEmailConfig,
  fetchEventAttendees,
  fetchEventOverview,
  fetchRenderGroup,
  previewEmail,
  saveEmailSettings,
  sendTestEmail,
} from '@/services/api/certificateAdminService'
import { palette } from '@/styles/palette'
import notification from '@/utils/notification'

export function EventEmailPage() {
  const { organizationId, eventId } = useParams()
  return <EventEmailEditor key={eventId} organizationId={organizationId} eventId={eventId} />
}

function EventEmailEditor({
  organizationId,
  eventId,
}: {
  organizationId?: string
  eventId?: string
}) {
  const [config, setConfig] = useState<CertificateEmailConfig | null>(null)
  const [settings, setSettings] = useState<CertificateEmailSettings | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState<{ subject: string; html: string; source?: string } | null>(
    null,
  )
  const [testOpen, setTestOpen] = useState(false)
  const [sendScope, setSendScope] = useState<'pending' | 'all' | null>(null)
  const sendingBatch = useCertificateEmailBatch(eventId)

  const applyConfig = useCallback((result: CertificateEmailConfig) => {
    setConfig(result)
    setSettings(
      result.saved
        ? result.settings
        : // Primera vez: la landing de descarga es este mismo sitio
          { ...result.settings, linkBaseUrl: window.location.origin },
    )
  }, [])

  useEffect(() => {
    if (!eventId) return
    fetchEmailConfig(eventId)
      .then(applyConfig)
      .catch(() => setLoadError(true))
  }, [eventId, applyConfig])

  useEffect(() => {
    if (!eventId || sendingBatch) return
    let active = true
    fetchEmailConfig(eventId)
      .then(({ stats }) => {
        if (active) setConfig((prev) => (prev?.event._id === eventId ? { ...prev, stats } : prev))
      })
      .catch(() => null)
    return () => {
      active = false
    }
  }, [eventId, sendingBatch])

  const [debouncedSettings] = useDebouncedValue(settings, 400)
  useEffect(() => {
    if (!eventId || !debouncedSettings) return
    let active = true
    previewEmail(eventId, debouncedSettings)
      .then((result) => {
        if (active) setPreview(result)
      })
      .catch(() => null)
    return () => {
      active = false
    }
  }, [eventId, debouncedSettings])

  const dirty = useMemo(
    () =>
      Boolean(
        config &&
          settings &&
          (!config.saved || JSON.stringify(config.settings) !== JSON.stringify(settings)),
      ),
    [config, settings],
  )

  const set = <K extends keyof CertificateEmailSettings>(
    key: K,
    value: CertificateEmailSettings[K],
  ) => setSettings((prev) => (prev ? { ...prev, [key]: value } : prev))

  const save = async () => {
    if (!eventId || !settings) return
    setSaving(true)
    try {
      const wasAutomatic = config?.settings.enabled && config.settings.autoSend
      const saved = await saveEmailSettings(eventId, settings)
      applyConfig(saved)
      notification.success({ message: 'Correo guardado' })
      if (!wasAutomatic && saved.settings.enabled && saved.settings.autoSend) {
        void emailCertificatesAutomatically(eventId)
      }
    } catch (err) {
      notification.error({ message: certificateEmailError(err, 'No se pudo guardar el correo') })
    } finally {
      setSaving(false)
    }
  }

  if (loadError) {
    return (
      <AdminPage title="Correo del certificado">
        <Alert color="red">No se pudo cargar el evento</Alert>
      </AdminPage>
    )
  }
  if (!config || !settings || !eventId) {
    return (
      <Group justify="center" p="xl">
        <Loader color="brand" />
      </Group>
    )
  }

  const designUrl = `/admin/org/${organizationId}/events/${eventId}/certificate`
  const attendeesUrl = `/admin/org/${organizationId}/events/${eventId}/attendees`
  const canSend = config.hasDesign && config.emailConfigured
  const bulkBlocked = !canSend || !config.settings.enabled || dirty || sendingBatch
  const bulkReason = !config.hasDesign
    ? 'El certificado necesita un diseño'
    : !config.emailConfigured
      ? 'El servidor de correo no está configurado'
      : dirty
        ? 'Guarda los cambios antes de enviar'
        : !config.settings.enabled
          ? 'Habilita el envío y guarda'
          : sendingBatch
            ? 'Hay un envío en curso'
            : ''

  return (
    <AdminPage
      title={<EventNameLink eventId={eventId} name={config.event.name} fw={800} />}
      description={
        <Group gap="xs">
          <Anchor component={Link} to={attendeesUrl} size="sm" c="brand.7">
            ← Asistentes
          </Anchor>
          <Text size="sm" c="dimmed">
            · Correo del certificado
          </Text>
        </Group>
      }
      actions={
        <>
          <Button
            component={Link}
            to={designUrl}
            variant="default"
            leftSection={<IconPalette size={16} />}
          >
            Diseño
          </Button>
          <Tooltip label="El certificado necesita un diseño" disabled={canSend}>
            <Button
              variant="default"
              leftSection={<IconSend size={16} />}
              onClick={() => setTestOpen(true)}
              disabled={!canSend}
            >
              Enviar prueba
            </Button>
          </Tooltip>
          <Button
            color="brand"
            leftSection={<IconDeviceFloppy size={16} />}
            onClick={save}
            loading={saving}
            disabled={!config.certificateId || !dirty}
          >
            Guardar
          </Button>
        </>
      }
    >
      <Stack gap="md" mb="md">
        {!config.hasDesign && (
          <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
            El correo solo se puede enviar cuando el certificado tiene un diseño.{' '}
            <Anchor component={Link} to={designUrl} fw={600}>
              Crear el diseño
            </Anchor>
          </Alert>
        )}
        {!config.emailConfigured && (
          <Alert color="red" icon={<IconAlertTriangle size={18} />}>
            El servidor no tiene configurado el envío de correos (AWS SES: AWS_ACCESS_KEY_ID,
            AWS_SECRET_ACCESS_KEY, AWS_REGION y AWS_SES_EMAIL_FROM). Puedes editar la plantilla,
            pero no se enviará nada.
          </Alert>
        )}
      </Stack>

      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Stack gap="md">
            <Card withBorder radius="md" padding="lg">
              <Text fw={700} mb="sm">
                Envío
              </Text>
              <Stack gap="sm">
                <Tooltip
                  label="Primero crea el diseño del certificado"
                  disabled={config.hasDesign}
                  position="top-start"
                >
                  <div>
                    <Switch
                      color="brand"
                      label="Habilitar envío de correos"
                      description="Activa los envíos automáticos y masivos de este evento"
                      checked={settings.enabled}
                      disabled={!config.hasDesign}
                      onChange={(e) => set('enabled', e.currentTarget.checked)}
                    />
                  </div>
                </Tooltip>
                <Switch
                  color="brand"
                  label="Enviar automáticamente al crear el certificado"
                  description="Envía el correo al inscribir asistentes y procesa los pendientes al activar esta opción"
                  checked={settings.autoSend}
                  disabled={!settings.enabled}
                  onChange={(e) => set('autoSend', e.currentTarget.checked)}
                />
                <Switch
                  color="brand"
                  label="Trato de usted"
                  description="El saludo y las variables {{certificatesLabel}} e {{instructions}} se escriben de usted"
                  checked={Boolean(settings.formal)}
                  onChange={(e) => set('formal', e.currentTarget.checked)}
                />
                <Switch
                  color="brand"
                  label="Adjuntar el certificado en PDF"
                  description="Apagado: el correo lleva solo el enlace para descargar. Encendido: adjunta el PDF a quien tiene un solo certificado y sus datos completos"
                  checked={Boolean(settings.attachPdf)}
                  onChange={(e) => set('attachPdf', e.currentTarget.checked)}
                />
                <Group gap="xs" mt={4}>
                  <Badge variant="light" color="gray">
                    {config.stats.total} personas
                    {config.stats.certificates && config.stats.certificates !== config.stats.total
                      ? ` · ${config.stats.certificates} certificados`
                      : ''}
                  </Badge>
                  <Badge variant="light" color="green">
                    {config.stats.sent} enviados
                  </Badge>
                  <Badge variant="light" color="brand">
                    {config.stats.pending} pendientes
                  </Badge>
                  {config.stats.failed > 0 && (
                    <Badge variant="light" color="red">
                      {config.stats.failed} con error
                    </Badge>
                  )}
                  {sendingBatch && (
                    <Badge color="orange" leftSection={<Loader size={10} color="white" />}>
                      Enviando…
                    </Badge>
                  )}
                </Group>
                <Group gap={0}>
                  <Tooltip label={bulkReason} disabled={!bulkBlocked}>
                    <Button
                      color="brand"
                      variant="light"
                      leftSection={<IconMailForward size={16} />}
                      disabled={bulkBlocked || !config.stats.pending}
                      onClick={() => setSendScope('pending')}
                      style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                    >
                      Enviar a pendientes ({config.stats.pending})
                    </Button>
                  </Tooltip>
                  <Menu position="bottom-end" withinPortal>
                    <Menu.Target>
                      <Button
                        color="brand"
                        variant="light"
                        px={8}
                        disabled={bulkBlocked}
                        style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }}
                      >
                        <IconChevronDown size={16} />
                      </Button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        leftSection={<IconUsers size={16} />}
                        onClick={() => setSendScope('all')}
                      >
                        Reenviar a todos ({config.stats.total})
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </Group>
              </Stack>
            </Card>

            <Card withBorder radius="md" padding="lg">
              <Text fw={700} mb="sm">
                Datos del correo
              </Text>
              <Stack gap="sm">
                <TextInput
                  label="Asunto"
                  value={settings.subject}
                  onChange={(e) => set('subject', e.currentTarget.value)}
                />
                <TextInput
                  label="Texto de vista previa"
                  description="Lo que se ve junto al asunto en la bandeja de entrada"
                  value={settings.preheader}
                  onChange={(e) => set('preheader', e.currentTarget.value)}
                />
                <Group grow>
                  <TextInput
                    label="Nombre del remitente"
                    placeholder="Ej. ACHO"
                    value={settings.fromName}
                    onChange={(e) => set('fromName', e.currentTarget.value)}
                  />
                  <TextInput
                    label="Responder a"
                    placeholder="soporte@…"
                    value={settings.replyTo}
                    onChange={(e) => set('replyTo', e.currentTarget.value)}
                  />
                </Group>
                <Group grow>
                  <ColorInput
                    label="Fondo"
                    value={settings.backgroundColor}
                    onChange={(value) => set('backgroundColor', value)}
                  />
                  <ColorInput
                    label="Fondo del contenido"
                    value={settings.contentBackgroundColor}
                    onChange={(value) => set('contentBackgroundColor', value)}
                  />
                </Group>
                <TextInput
                  label="URL de la página de descarga"
                  description="El enlace del correo será esta URL + /descarga/<id>"
                  value={settings.linkBaseUrl}
                  onChange={(e) => set('linkBaseUrl', e.currentTarget.value)}
                />
                <Box>
                  <Text size="sm" fw={500} mb={4}>
                    Variables (clic para copiar)
                  </Text>
                  <Group gap={6}>
                    {config.variables.map((variable) => (
                      <CopyButton key={variable.key} value={`{{${variable.key}}}`}>
                        {({ copied, copy }) => (
                          <Tooltip label={copied ? 'Copiado' : variable.label}>
                            <Badge
                              variant="light"
                              color={copied ? 'green' : 'brand'}
                              style={{ cursor: 'pointer', textTransform: 'none' }}
                              onClick={copy}
                            >
                              {`{{${variable.key}}}`}
                            </Badge>
                          </Tooltip>
                        )}
                      </CopyButton>
                    ))}
                  </Group>
                </Box>
              </Stack>
            </Card>

            <Card withBorder radius="md" padding="lg">
              <Group justify="space-between" mb="sm">
                <Text fw={700}>Estructura y contenido</Text>
                <Group gap="xs">
                  <SegmentedControl
                    size="xs"
                    data={[
                      { value: 'blocks', label: 'Bloques' },
                      { value: 'html', label: 'HTML' },
                    ]}
                    value={settings.mode ?? 'blocks'}
                    onChange={(value) => {
                      if (value === 'blocks') return set('mode', 'blocks')
                      // Al pasar a HTML se parte del correo actual con las variables sin reemplazar
                      setSettings({
                        ...settings,
                        mode: 'html',
                        html: settings.html?.trim() ? settings.html : preview?.source ?? '',
                      })
                    }}
                  />
                  {config.defaultBody && settings.mode !== 'html' && (
                    <Button
                      variant="light"
                      color="brand"
                      size="xs"
                      onClick={() => setSettings({ ...settings, ...config.defaultBody })}
                    >
                      Usar plantilla para PDF adjunto
                    </Button>
                  )}
                </Group>
              </Group>
              {settings.mode === 'html' ? (
                <HtmlEmailEditor
                  html={settings.html ?? ''}
                  plainText={settings.plainText ?? ''}
                  onChange={(patch) => setSettings({ ...settings, ...patch })}
                  onRegenerate={() => preview?.source && set('html', preview.source)}
                />
              ) : (
                <EmailBlocksEditor
                  blocks={settings.blocks}
                  onChange={(blocks) => set('blocks', blocks)}
                />
              )}
            </Card>
          </Stack>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 7 }}>
          <Card
            withBorder
            radius="md"
            padding={0}
            style={{ position: 'sticky', top: 16, overflow: 'hidden' }}
          >
            <Box px="md" py="sm" style={{ borderBottom: `1px solid ${palette.border}` }}>
              <Text size="xs" c="dimmed">
                Vista previa con datos de ejemplo
              </Text>
              <Text fw={600} size="sm" lineClamp={1}>
                {preview?.subject ?? '…'}
              </Text>
            </Box>
            {preview ? (
              <iframe
                title="Vista previa del correo"
                srcDoc={preview.html}
                sandbox=""
                style={{ width: '100%', height: '75vh', border: 0, display: 'block' }}
              />
            ) : (
              <Group justify="center" p="xl">
                <Loader color="brand" />
              </Group>
            )}
          </Card>
        </Grid.Col>
      </Grid>

      <TestEmailModal
        opened={testOpen}
        onClose={() => setTestOpen(false)}
        eventId={eventId}
        settings={settings}
      />
      <Modal
        opened={sendScope !== null}
        onClose={() => setSendScope(null)}
        title={<Text fw={700}>Enviar correos</Text>}
        centered
      >
        <ConfirmSend
          eventId={eventId}
          scope={sendScope ?? 'pending'}
          count={sendScope === 'all' ? config.stats.total : config.stats.pending}
          delayMs={config.batchDelayMs}
          onStart={() => setSendScope(null)}
          onCancel={() => setSendScope(null)}
        />
      </Modal>
    </AdminPage>
  )
}

function ConfirmSend({
  eventId,
  scope,
  count,
  delayMs,
  onStart,
  onCancel,
}: {
  eventId: string
  scope: 'pending' | 'all'
  count: number
  delayMs: number
  onStart: () => void
  onCancel: () => void
}) {
  const send = async () => {
    try {
      const batch = emailEventCertificates(eventId, scope, delayMs)
      onStart()
      await batch
    } catch (err) {
      notification.error({ message: certificateEmailError(err, 'No se pudo completar el envío') })
    }
  }

  return (
    <Stack gap="md">
      <Text size="sm">
        {scope === 'all'
          ? `Se reenviará el correo a las ${count.toLocaleString('es-CO')} personas con certificado (un correo por persona).`
          : `Se enviará un correo a cada una de las ${count.toLocaleString('es-CO')} personas que aún no lo han recibido.`}{' '}
        Las personas sin correo válido se omiten. Mantén la pestaña abierta durante el envío.
      </Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={onCancel}>
          Cancelar
        </Button>
        <Button color="brand" onClick={send}>
          Enviar
        </Button>
      </Group>
    </Stack>
  )
}

function TestEmailModal({
  opened,
  onClose,
  eventId,
  settings,
}: {
  opened: boolean
  onClose: () => void
  eventId: string
  settings: CertificateEmailSettings
}) {
  const [to, setTo] = useState('')
  const [sending, setSending] = useState(false)
  const [attendeeId, setAttendeeId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, 300)
  const [options, setOptions] = useState<{ value: string; label: string }[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!opened) return
    let active = true
    setSearching(true)
    fetchEventAttendees(eventId, { q: debouncedSearch.trim() || undefined, page: 1, limit: 20 })
      .then((result) => {
        if (!active) return
        setOptions((current) => {
          // Conserva la opción elegida aunque no esté en la búsqueda actual
          const selected = current.find((o) => o.value === attendeeId)
          const next = result.items.map((a) => {
            const name = a.member?.properties?.fullName || 'Sin nombre'
            const email = a.member?.properties?.email
            const work = a.properties?.workNumber ? ` · Trabajo ${a.properties.workNumber}` : ''
            return { value: a._id, label: `${name}${email ? ` (${email})` : ''}${work}` }
          })
          return selected && !next.some((o) => o.value === selected.value)
            ? [selected, ...next]
            : next
        })
      })
      .catch(() => active && setOptions([]))
      .finally(() => active && setSearching(false))
    return () => {
      active = false
    }
    // attendeeId solo se usa para conservar la opción elegida
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, eventId, debouncedSearch])

  const send = async () => {
    setSending(true)
    try {
      let pdf: Blob | null
      if (!settings.attachPdf) {
        pdf = null
      } else if (attendeeId) {
        // Igual que el envío real: adjunta solo si tiene un certificado y no
        // debe completar su registro
        const group = await fetchRenderGroup(attendeeId)
        const item = group.items.find((i) => i.attendee._id === attendeeId)
        if (!item) throw new Error('No se encontró el certificado del asistente')
        const attach = group.items.length === 1 && !group.needsRegistration
        pdf = attach ? await renderCertificatePdf(group.certificate, item.values) : null
      } else {
        const { certificate, event } = await fetchEventOverview(eventId)
        if (!certificate?.elements.length) throw new Error('El certificado necesita un diseño')
        const values = certificateSampleValues(event.name, certificate.fields ?? [])
        pdf = await renderCertificatePdf(certificate, {
          ...values,
          fullName: 'María Fernanda Gómez',
        })
      }
      const result = await sendTestEmail(eventId, to.trim(), settings, pdf, attendeeId ?? undefined)
      notification.success({
        message: `Correo de prueba enviado a ${result.to}${result.attached === false ? ' (sin PDF adjunto)' : ''}`,
      })
      onClose()
    } catch (err) {
      notification.error({ message: certificateEmailError(err, 'No se pudo enviar la prueba') })
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700}>Enviar correo de prueba</Text>}
      centered
    >
      <Stack gap="sm">
        <Text size="xs" c="dimmed">
          {attendeeId
            ? 'Se envía el correo tal como le llegaría a este asistente (nombre, certificados, instrucciones, enlace y PDF), pero solo al correo de prueba. No se marca como enviado.'
            : 'Se envía la versión actual del correo con datos y PDF de ejemplo. Elige un asistente para probar con sus datos reales.'}
        </Text>
        <Select
          label="Datos de"
          placeholder="Ejemplo (María Fernanda Gómez)"
          searchable
          clearable
          data={options}
          value={attendeeId}
          onChange={setAttendeeId}
          searchValue={search}
          onSearchChange={setSearch}
          filter={({ options }) => options}
          nothingFoundMessage={searching ? 'Buscando…' : 'Sin resultados'}
          rightSection={searching ? <Loader size={14} /> : undefined}
        />
        <TextInput
          label="Enviar a"
          placeholder="tucorreo@ejemplo.com"
          value={to}
          onChange={(e) => setTo(e.currentTarget.value)}
          data-autofocus
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button color="brand" onClick={send} loading={sending} disabled={!to.includes('@')}>
            Enviar
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

// Modo HTML: el correo completo como código, con {{variables}}
function HtmlEmailEditor({
  html,
  plainText,
  onChange,
  onRegenerate,
}: {
  html: string
  plainText: string
  onChange: (patch: { html?: string; plainText?: string }) => void
  onRegenerate: () => void
}) {
  const [imageUrl, setImageUrl] = useState('')
  const imageTag = `<img src="${imageUrl}" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;">`

  return (
    <Stack gap="sm">
      <Text size="xs" c="dimmed">
        Edita el correo completo. Las variables como {'{{fullName}}'}, {'{{instructions}}'} o{' '}
        {'{{link}}'} se reemplazan al enviar (el enlace de un botón va en href=&quot;{'{{link}}'}
        &quot;). Usa estilos en línea: muchos clientes de correo ignoran las hojas de estilo.
      </Text>
      <Group gap="xs" justify="flex-end">
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <Button variant="subtle" color="brand" size="xs">
              Regenerar desde los bloques
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>Se perderán los cambios hechos en el HTML</Menu.Label>
            <Menu.Item color="red" onClick={onRegenerate}>
              Reemplazar el HTML actual
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
      <Textarea
        label="HTML del correo"
        value={html}
        onChange={(e) => onChange({ html: e.currentTarget.value })}
        autosize
        minRows={16}
        maxRows={32}
        spellCheck={false}
        styles={{ input: { fontFamily: 'monospace', fontSize: 12, whiteSpace: 'pre' } }}
      />
      <Stack gap={4}>
        <ImageUrlInput
          label="Imagen para usar en el HTML"
          value={imageUrl}
          onChange={setImageUrl}
        />
        {imageUrl && (
          <Group gap="xs">
            <CopyButton value={imageUrl}>
              {({ copied, copy }) => (
                <Button size="xs" variant="light" color={copied ? 'green' : 'brand'} onClick={copy}>
                  {copied ? 'Copiado' : 'Copiar URL'}
                </Button>
              )}
            </CopyButton>
            <CopyButton value={imageTag}>
              {({ copied, copy }) => (
                <Button size="xs" variant="light" color={copied ? 'green' : 'brand'} onClick={copy}>
                  {copied ? 'Copiado' : 'Copiar etiqueta <img>'}
                </Button>
              )}
            </CopyButton>
          </Group>
        )}
      </Stack>
      <Textarea
        label="Versión en texto plano (opcional)"
        description="Para clientes que no muestran HTML. Si la dejas vacía se genera a partir del HTML."
        value={plainText}
        onChange={(e) => onChange({ plainText: e.currentTarget.value })}
        autosize
        minRows={3}
        maxRows={10}
      />
    </Stack>
  )
}
