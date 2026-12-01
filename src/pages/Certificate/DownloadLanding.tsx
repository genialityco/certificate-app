import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import {
  Alert,
  Anchor,
  Button,
  Card,
  Checkbox,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { IconId, IconUserPlus } from '@tabler/icons-react'

import { formatEventName, formatPersonName } from '@/features/admin/format'
import { CertificateGroupView } from '@/features/certificates/CertificateGroupView'
import { type RegistrationResult, type RenderGroup } from '@/features/certificates/types'
import {
  completeIdNumber,
  fetchRenderGroup,
  registerAttendee,
} from '@/services/api/certificateAdminService'
import { palette } from '@/styles/palette'
import notification from '@/utils/notification'

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

const cleanId = (value: string) => value.replace(/[.\s,-]/g, '')

// Página a la que lleva el enlace del correo: /descarga/:attendeeId
// - Quien se cargó sin cuenta completa el registro de la organización.
// - A quien le falta el documento lo escribe antes de descargar.
// - Si tiene varios certificados en el evento (uno por trabajo) se listan todos.
export function DownloadLanding() {
  const { attendeeId } = useParams()
  const navigate = useNavigate()
  const [group, setGroup] = useState<RenderGroup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [registered, setRegistered] = useState<RegistrationResult | null>(null)

  useEffect(() => {
    if (!attendeeId) return
    fetchRenderGroup(attendeeId)
      .then(setGroup)
      .catch((err) => setError(errorMessage(err, 'No encontramos este certificado')))
  }, [attendeeId])

  const onRegistered = (result: RegistrationResult) => {
    setRegistered(result)
    setGroup(result)
    // Si sus certificados pasaron a la cuenta que ya tenía, el enlace cambia
    if (result.mergedAttendeeId && result.mergedAttendeeId !== attendeeId) {
      navigate(`/descarga/${result.mergedAttendeeId}`, { replace: true })
    }
  }

  const fullName = group?.member?.properties.fullName?.trim()
  const name = fullName ? formatPersonName(fullName) : ''
  const ready = group && !group.needsRegistration && !group.missingIdNumber

  return (
    <Stack
      align="center"
      gap="md"
      px={16}
      py={40}
      style={{
        width: '100%',
        minHeight: '100vh',
        background: `linear-gradient(180deg, ${palette.primarySoft} 0%, ${palette.surface} 70%)`,
        color: palette.text,
      }}
    >
      <Title order={2} ta="center">
        {name ? `Hola, ${name}` : 'Descarga tu certificado'}
      </Title>
      {group?.event?.name && (
        <Text c="dimmed" ta="center">
          {formatEventName(group.event.name)}
        </Text>
      )}
      {error && <Alert color="red">{error}</Alert>}
      {!error && !group && <Loader color="brand" size="lg" />}

      {group?.needsRegistration && attendeeId && (
        <RegistrationForm attendeeId={attendeeId} group={group} onCompleted={onRegistered} />
      )}
      {group && !group.needsRegistration && group.missingIdNumber && attendeeId && (
        <IdNumberForm attendeeId={attendeeId} onCompleted={setGroup} />
      )}

      {registered && (
        <Alert color="green" maw={640} w="100%" title="¡Registro completo!">
          {registered.accountCreated ? (
            <>
              Ya puedes entrar a la app de ACHO con tu correo <b>{registered.loginEmail}</b> y tu
              número de identificación como contraseña. Allí también verás tus certificados.
            </>
          ) : registered.hasAccount === false ? (
            <>
              Tus certificados quedaron junto a tus registros anteriores en ACHO. Ya puedes
              descargarlos aquí.
            </>
          ) : (
            <>
              Tus certificados quedaron en tu cuenta de ACHO ({registered.loginEmail}). Entra a la
              app con ese correo para verlos.
            </>
          )}
        </Alert>
      )}
      {ready && <CertificateGroupView group={group} count />}
    </Stack>
  )
}

function RegistrationForm({
  attendeeId,
  group,
  onCompleted,
}: {
  attendeeId: string
  group: RenderGroup
  onCompleted: (data: RegistrationResult) => void
}) {
  const props = group.member?.properties ?? {}
  const [fullName, setFullName] = useState(props.fullName ?? '')
  const [idNumber, setIdNumber] = useState('')
  const [confirm, setConfirm] = useState('')
  const [phone, setPhone] = useState(props.phone ?? '')
  const [country, setCountry] = useState(props.country || 'Colombia')
  const [specialty, setSpecialty] = useState<string | null>(props.specialty || null)
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mismatch = Boolean(confirm) && cleanId(confirm) !== cleanId(idNumber)
  // El Select de Mantine falla con opciones repetidas: se limpian espacios, vacíos y duplicados.
  const specialties = useMemo(
    () => [
      ...new Set((group.registration?.specialties ?? []).map((s) => s.trim()).filter(Boolean)),
    ],
    [group.registration?.specialties],
  )
  const count = group.items.length

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (cleanId(idNumber).length < 6) {
      setError('Escribe tu número de identificación completo (mínimo 6 caracteres)')
      return
    }
    if (mismatch || !specialty || !consent) return
    setSaving(true)
    setError(null)
    try {
      onCompleted(
        await registerAttendee(attendeeId, {
          fullName: fullName.trim(),
          idNumber: cleanId(idNumber),
          phone: phone.trim(),
          country: country.trim(),
          specialty,
          dataTreatmentConsent: consent,
        }),
      )
      notification.success({ message: 'Registro completo. Ya puedes descargar tu certificado.' })
    } catch (err) {
      setError(errorMessage(err, 'No se pudo completar tu registro'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card withBorder radius="md" padding="lg" w="100%" maw={480}>
      <form onSubmit={submit}>
        <Stack gap="sm">
          <Stack gap={4} align="center">
            <IconUserPlus size={36} color={palette.primary} />
            <Text fw={700} ta="center">
              Completa tu registro en ACHO
            </Text>
            <Text size="sm" c="dimmed" ta="center">
              {count > 1 ? `Tus ${count} certificados están listos.` : 'Tu certificado está listo.'}{' '}
              Para {count > 1 ? 'descargarlos' : 'descargarlo'} completa estos datos. Con tu correo
              y tu número de identificación podrás entrar a la app de ACHO.
            </Text>
          </Stack>
          <TextInput label="Correo electrónico" value={props.email ?? ''} disabled />
          <TextInput
            label="Nombre completo"
            description="Así aparecerá en tu certificado"
            value={fullName}
            onChange={(e) => setFullName(e.currentTarget.value)}
            required
          />
          <TextInput
            label="Número de identificación"
            description="Será tu contraseña para entrar a la app"
            value={idNumber}
            onChange={(e) => setIdNumber(e.currentTarget.value)}
            autoComplete="off"
            required
          />
          <TextInput
            label="Confirma tu número de identificación"
            value={confirm}
            onChange={(e) => setConfirm(e.currentTarget.value)}
            autoComplete="off"
            error={mismatch ? 'Los números no coinciden' : undefined}
            required
          />
          <TextInput
            label="Teléfono"
            value={phone}
            onChange={(e) => setPhone(e.currentTarget.value)}
            inputMode="tel"
            required
          />
          <TextInput
            label="País"
            value={country}
            onChange={(e) => setCountry(e.currentTarget.value)}
            required
          />
          {specialties.length ? (
            <Select
              label="Especialidad"
              data={specialties}
              value={specialty}
              onChange={setSpecialty}
              searchable
              required
              comboboxProps={{ withinPortal: true }}
            />
          ) : (
            <TextInput
              label="Especialidad"
              value={specialty ?? ''}
              onChange={(e) => setSpecialty(e.currentTarget.value)}
              required
            />
          )}
          <Checkbox
            checked={consent}
            onChange={(e) => setConsent(e.currentTarget.checked)}
            label={
              <Text size="xs">
                <ConsentLabel
                  text={
                    group.registration?.consentLabel ||
                    'Autorizo a ACHO para el tratamiento de mis datos personales.'
                  }
                />
              </Text>
            }
          />
          {error && <Alert color="red">{error}</Alert>}
          <Button
            type="submit"
            color="brand"
            loading={saving}
            disabled={!fullName || !idNumber || !confirm || mismatch || !specialty || !consent}
          >
            {count > 1 ? 'Registrarme y ver mis certificados' : 'Registrarme y ver mi certificado'}
          </Button>
        </Stack>
      </form>
    </Card>
  )
}

// Igual que el registro de la app de ACHO: el "AQUÍ" del texto de la
// organización abre la política de tratamiento de datos
const PRIVACY_POLICY_URL = 'https://acho.com.co/proteccion-de-datos/'

function ConsentLabel({ text }: { text: string }) {
  const marker = 'AQUÍ'
  const index = text.indexOf(marker)
  if (index === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, index)}
      <Anchor
        href={PRIVACY_POLICY_URL}
        target="_blank"
        rel="noopener noreferrer"
        size="xs"
        // Que el clic abra la política sin marcar la casilla
        onClick={(e) => e.stopPropagation()}
      >
        {marker}
      </Anchor>
      {text.slice(index + marker.length)}
    </>
  )
}

function IdNumberForm({
  attendeeId,
  onCompleted,
}: {
  attendeeId: string
  onCompleted: (data: RenderGroup) => void
}) {
  const [idNumber, setIdNumber] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mismatch = Boolean(confirm) && cleanId(confirm) !== cleanId(idNumber)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (cleanId(idNumber).length < 5) {
      setError('Escribe tu número de identificación completo')
      return
    }
    if (mismatch) return
    setSaving(true)
    setError(null)
    try {
      onCompleted(await completeIdNumber(attendeeId, idNumber))
      notification.success({ message: 'Datos guardados. Ya puedes descargar tu certificado.' })
    } catch (err) {
      setError(errorMessage(err, 'No se pudo guardar tu documento'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card withBorder radius="md" padding="lg" w="100%" maw={440}>
      <form onSubmit={submit}>
        <Stack gap="sm">
          <Stack gap={4} align="center">
            <IconId size={36} color={palette.primary} />
            <Text fw={700} ta="center">
              Completa tus datos para continuar
            </Text>
            <Text size="sm" c="dimmed" ta="center">
              Tu certificado necesita tu número de identificación. Escríbelo para poder descargarlo.
            </Text>
          </Stack>
          <TextInput
            label="Número de identificación"
            value={idNumber}
            onChange={(e) => setIdNumber(e.currentTarget.value)}
            inputMode="numeric"
            autoComplete="off"
            required
          />
          <TextInput
            label="Confirma tu número de identificación"
            value={confirm}
            onChange={(e) => setConfirm(e.currentTarget.value)}
            inputMode="numeric"
            autoComplete="off"
            error={mismatch ? 'Los números no coinciden' : undefined}
            required
          />
          {error && <Alert color="red">{error}</Alert>}
          <Button
            type="submit"
            color="brand"
            loading={saving}
            disabled={!idNumber || !confirm || mismatch}
          >
            Continuar con la descarga
          </Button>
        </Stack>
      </form>
    </Card>
  )
}
