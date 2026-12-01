import { useRef, useState } from 'react'

import {
  ActionIcon,
  Button,
  Card,
  ColorInput,
  FileButton,
  Group,
  Menu,
  NumberInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Textarea,
  Tooltip,
} from '@mantine/core'
import {
  IconArrowDown,
  IconArrowUp,
  IconCertificate,
  IconClick,
  IconCode,
  IconH1,
  IconLineDashed,
  IconPhoto,
  IconPlus,
  IconSeparatorHorizontal,
  IconTextSize,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react'

import {
  type EmailAlign,
  type EmailBlock,
  type EmailBlockType,
} from '@/features/certificates/types'
import { uploadImage } from '@/services/api/certificateAdminService'
import notification from '@/utils/notification'

const BLOCK_META: Record<EmailBlockType, { label: string; icon: JSX.Element }> = {
  certificate: { label: 'Mensaje del certificado', icon: <IconCertificate size={16} /> },
  heading: { label: 'Título', icon: <IconH1 size={16} /> },
  text: { label: 'Texto', icon: <IconTextSize size={16} /> },
  button: { label: 'Botón de descarga', icon: <IconClick size={16} /> },
  image: { label: 'Imagen', icon: <IconPhoto size={16} /> },
  divider: { label: 'Línea divisoria', icon: <IconSeparatorHorizontal size={16} /> },
  spacer: { label: 'Espacio', icon: <IconLineDashed size={16} /> },
  html: { label: 'HTML personalizado', icon: <IconCode size={16} /> },
}

const newId = () => Math.random().toString(36).slice(2, 10)

const createBlock = (type: EmailBlockType): EmailBlock => {
  const id = newId()
  switch (type) {
    case 'certificate':
      return {
        id,
        type,
        label: '',
        title: '{{eventName}}',
        greeting: '{{greeting}}',
        message: '',
        closing: '',
        signature: '',
        headerColor: '#222f59',
      }
    case 'heading':
      return { id, type, text: 'Título', align: 'center', color: '#1f2d3d', size: 26 }
    case 'text':
      return { id, type, text: '', align: 'center', color: '#3d4b5c', size: 16 }
    case 'button':
      return {
        id,
        type,
        text: 'Descargar certificado',
        align: 'center',
        color: '#4d93d0',
        textColor: '#ffffff',
      }
    case 'image':
      return { id, type, url: '', width: 200, align: 'center', alt: '' }
    case 'divider':
      return { id, type, color: '#e3ecf5' }
    case 'spacer':
      return { id, type, height: 16 }
    default:
      return { id, type: 'html', html: '<p style="margin:0">{{fullName}}</p>' }
  }
}

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Izq.' },
  { value: 'center', label: 'Centro' },
  { value: 'right', label: 'Der.' },
]

interface Props {
  blocks: EmailBlock[]
  onChange: (blocks: EmailBlock[]) => void
}

export function EmailBlocksEditor({ blocks, onChange }: Props) {
  const update = (id: string, patch: Partial<EmailBlock>) =>
    onChange(blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as EmailBlock) : b)))

  const move = (index: number, delta: number) => {
    const next = [...blocks]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    onChange(next)
  }

  const add = (type: EmailBlockType) => onChange([...blocks, createBlock(type)])
  const remove = (id: string) => onChange(blocks.filter((b) => b.id !== id))

  return (
    <Stack gap="sm">
      {blocks.map((block, index) => (
        <Card key={block.id} withBorder radius="md" padding="sm">
          <Group justify="space-between" mb="xs">
            <Group gap={6}>
              {BLOCK_META[block.type].icon}
              <Text size="sm" fw={600}>
                {BLOCK_META[block.type].label}
              </Text>
            </Group>
            <Group gap={2}>
              <Tooltip label="Subir">
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <IconArrowUp size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Bajar">
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  disabled={index === blocks.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <IconArrowDown size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Eliminar bloque">
                <ActionIcon variant="subtle" color="red" onClick={() => remove(block.id)}>
                  <IconTrash size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          </Group>
          <BlockFields block={block} onChange={(patch) => update(block.id, patch)} />
        </Card>
      ))}

      <Menu position="bottom-start" withinPortal>
        <Menu.Target>
          <Button variant="light" color="brand" leftSection={<IconPlus size={16} />}>
            Agregar bloque
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {(Object.keys(BLOCK_META) as EmailBlockType[]).map((type) => (
            <Menu.Item key={type} leftSection={BLOCK_META[type].icon} onClick={() => add(type)}>
              {BLOCK_META[type].label}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    </Stack>
  )
}

function BlockFields({
  block,
  onChange,
}: {
  block: EmailBlock
  onChange: (patch: Partial<EmailBlock>) => void
}) {
  const alignControl = 'align' in block && (
    <SegmentedControl
      size="xs"
      data={ALIGN_OPTIONS}
      value={block.align ?? 'center'}
      onChange={(value) => onChange({ align: value as EmailAlign })}
    />
  )

  switch (block.type) {
    case 'certificate':
      return (
        <Stack gap="xs">
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              Imagen de encabezado (opcional)
            </Text>
            <Text size="xs" c="dimmed">
              Reemplaza la franja de color. Recomendado: 1200 px de ancho o más. Si dejas la
              etiqueta y el título, aparecen en una franja debajo de la imagen.
            </Text>
            <ImageUrlInput
              value={block.headerImage ?? ''}
              onChange={(headerImage) => onChange({ headerImage: headerImage || undefined })}
            />
          </Stack>
          <Group gap="xs" align="flex-end">
            <TextInput
              label="Etiqueta del encabezado"
              style={{ flex: 1 }}
              value={block.label}
              onChange={(e) => onChange({ label: e.currentTarget.value })}
            />
            <ColorInput
              label="Color del encabezado"
              w={150}
              value={block.headerColor}
              onChange={(headerColor) => onChange({ headerColor })}
            />
          </Group>
          <TextInput
            label="Título"
            value={block.title}
            onChange={(e) => onChange({ title: e.currentTarget.value })}
          />
          <TextInput
            label="Saludo"
            value={block.greeting}
            onChange={(e) => onChange({ greeting: e.currentTarget.value })}
          />
          <Textarea
            label="Mensaje"
            description="Usa **texto** para aplicar negrita."
            value={block.message}
            onChange={(e) => onChange({ message: e.currentTarget.value })}
            autosize
            minRows={4}
          />
          <Group gap="xs" grow>
            <TextInput
              label="Despedida"
              value={block.closing}
              onChange={(e) => onChange({ closing: e.currentTarget.value })}
            />
            <TextInput
              label="Firma"
              value={block.signature}
              onChange={(e) => onChange({ signature: e.currentTarget.value })}
            />
          </Group>
        </Stack>
      )
    case 'heading':
    case 'text':
      return (
        <Stack gap="xs">
          {block.type === 'heading' ? (
            <TextInput
              value={block.text}
              onChange={(e) => onChange({ text: e.currentTarget.value })}
            />
          ) : (
            <Textarea
              value={block.text}
              onChange={(e) => onChange({ text: e.currentTarget.value })}
              autosize
              minRows={3}
            />
          )}
          <Group gap="xs" align="flex-end">
            {alignControl}
            <ColorInput
              size="xs"
              w={120}
              value={block.color}
              onChange={(color) => onChange({ color })}
            />
            <NumberInput
              size="xs"
              w={80}
              suffix=" px"
              min={10}
              max={48}
              value={block.size}
              onChange={(size) => onChange({ size: Number(size) || undefined })}
            />
          </Group>
        </Stack>
      )
    case 'button':
      return (
        <Stack gap="xs">
          <TextInput
            value={block.text}
            onChange={(e) => onChange({ text: e.currentTarget.value })}
            description="Lleva a la página de descarga del certificado"
          />
          <Group gap="xs" align="flex-end">
            {alignControl}
            <ColorInput
              size="xs"
              w={120}
              label="Fondo"
              value={block.color}
              onChange={(color) => onChange({ color })}
            />
            <ColorInput
              size="xs"
              w={120}
              label="Texto"
              value={block.textColor}
              onChange={(textColor) => onChange({ textColor })}
            />
          </Group>
        </Stack>
      )
    case 'image':
      return <ImageFields block={block} onChange={onChange} alignControl={alignControl} />
    case 'divider':
      return (
        <ColorInput
          size="xs"
          w={140}
          value={block.color}
          onChange={(color) => onChange({ color })}
        />
      )
    case 'spacer':
      return (
        <NumberInput
          size="xs"
          w={120}
          suffix=" px"
          min={4}
          max={120}
          value={block.height}
          onChange={(height) => onChange({ height: Number(height) || 16 })}
        />
      )
    case 'html':
      return (
        <Stack gap="xs">
          <Textarea
            label="HTML"
            value={block.html}
            onChange={(e) => onChange({ html: e.currentTarget.value })}
            autosize
            minRows={4}
            maxRows={10}
            styles={{ input: { fontFamily: 'monospace', fontSize: 12 } }}
          />
          <Textarea
            label="Versión en texto plano"
            value={block.plainText ?? ''}
            onChange={(e) => onChange({ plainText: e.currentTarget.value })}
            autosize
            minRows={2}
            maxRows={8}
          />
        </Stack>
      )
  }
}

// URL de imagen con botón para subirla (bloques, encabezado y modo HTML)
function ImageUrlInput({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (url: string) => void
  label?: string
}) {
  const [uploading, setUploading] = useState(false)
  const resetRef = useRef<() => void>(null)

  const upload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    try {
      onChange(await uploadImage(file))
    } catch {
      notification.error({ message: 'No se pudo subir la imagen' })
    } finally {
      setUploading(false)
      resetRef.current?.()
    }
  }

  return (
    <Group gap="xs" align="flex-end" wrap="nowrap">
      <TextInput
        style={{ flex: 1 }}
        label={label}
        placeholder="https://…"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
      <FileButton onChange={upload} accept="image/png,image/jpeg,image/gif" resetRef={resetRef}>
        {(props) => (
          <Button
            {...props}
            variant="default"
            loading={uploading}
            leftSection={<IconUpload size={14} />}
          >
            {value ? 'Cambiar' : 'Subir'}
          </Button>
        )}
      </FileButton>
    </Group>
  )
}

function ImageFields({
  block,
  onChange,
  alignControl,
}: {
  block: Extract<EmailBlock, { type: 'image' }>
  onChange: (patch: Partial<EmailBlock>) => void
  alignControl: React.ReactNode
}) {
  return (
    <Stack gap="xs">
      <ImageUrlInput value={block.url} onChange={(url) => onChange({ url })} />
      <Group gap="xs" align="flex-end">
        {alignControl}
        <NumberInput
          size="xs"
          w={100}
          label="Ancho"
          suffix=" px"
          min={20}
          max={600}
          value={block.width}
          onChange={(width) => onChange({ width: Number(width) || 200 })}
        />
        <TextInput
          size="xs"
          label="Texto alternativo"
          value={block.alt ?? ''}
          onChange={(e) => onChange({ alt: e.currentTarget.value })}
        />
      </Group>
    </Stack>
  )
}

export { ImageUrlInput }
