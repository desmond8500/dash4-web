<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { crop34 } from '@/utils/badges'

/**
 * Photo d'identité prise avec la webcam (ou la caméra d'une tablette) : cadre 3:4 au centre de l'image,
 * photo de 600 × 800 px en JPEG. La caméra s'arrête dès la fenêtre fermée.
 */
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ captured: [file: File] }>()

const video = ref<HTMLVideoElement | null>(null)
const shot = ref<string | null>(null)
const error = ref<string | null>(null)
const starting = ref(false)
let stream: MediaStream | null = null
let blob: Blob | null = null

async function start(): Promise<void> {
  error.value = null
  shot.value = null
  blob = null
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = "Ce navigateur ne donne pas accès à la caméra (il faut une page en https et un navigateur récent)."
    return
  }
  starting.value = true
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
    await nextTick()
    if (video.value) {
      video.value.srcObject = stream
      await video.value.play()
    }
  } catch (e) {
    const name = (e as DOMException)?.name
    error.value = name === 'NotAllowedError'
      ? "L'accès à la caméra a été refusé : autorisez-le dans la barre d'adresse du navigateur, puis réessayez."
      : name === 'NotFoundError' ? 'Aucune caméra trouvée sur cet appareil.' : "La caméra n'a pas pu démarrer."
  } finally {
    starting.value = false
  }
}

function stop(): void {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

watch(visible, (open) => (open ? void start() : stop()))
onBeforeUnmount(stop)

function capture(): void {
  const v = video.value
  if (!v || !v.videoWidth) return
  const { sx, sy, sw, sh } = crop34(v.videoWidth, v.videoHeight)
  const canvas = document.createElement('canvas')
  canvas.width = 600
  canvas.height = 800
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // L'image de la caméra frontale est affichée en miroir : la photo, elle, est à l'endroit
  ctx.drawImage(v, sx, sy, sw, sh, 0, 0, 600, 800)
  canvas.toBlob((b) => {
    if (!b) return
    blob = b
    shot.value = URL.createObjectURL(b)
  }, 'image/jpeg', 0.9)
}

function retake(): void {
  if (shot.value) URL.revokeObjectURL(shot.value)
  shot.value = null
  blob = null
}

function use(): void {
  if (!blob) return
  emit('captured', new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' }))
  visible.value = false
}
</script>

<template>
  <Dialog v-model:visible="visible" header="Prendre la photo" modal :style="{ width: '520px' }" :breakpoints="{ '560px': '96vw' }" @hide="retake">
    <Message v-if="error" severity="warn" :closable="false">{{ error }}</Message>
    <div v-else class="camera">
      <img v-if="shot" :src="shot" alt="Photo prise" class="shot" loading="lazy" />
      <template v-else>
        <video ref="video" playsinline muted class="live" />
        <div class="frame" aria-hidden="true" />
      </template>
    </div>
    <p v-if="!error && !shot" class="muted small">Placez le visage dans le cadre, de face, sur un fond clair.</p>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button v-if="error" label="Réessayer" icon="pi pi-refresh" :loading="starting" @click="start" />
      <template v-else-if="shot">
        <Button label="Reprendre" icon="pi pi-replay" severity="secondary" @click="retake" />
        <Button label="Utiliser cette photo" icon="pi pi-check" @click="use" />
      </template>
      <Button v-else label="Prendre la photo" icon="pi pi-camera" :loading="starting" @click="capture" />
    </template>
  </Dialog>
</template>

<style scoped>
.camera {
  position: relative;
  display: flex;
  justify-content: center;
  background: #000;
  border-radius: 0.5rem;
  overflow: hidden;
  aspect-ratio: 4 / 3;
}

.live {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
}

/* Cadre 3:4 au centre : ce qui sera gardé */
.frame {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  aspect-ratio: 3 / 4;
  transform: translateX(-50%);
  box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.45);
  border: 2px solid rgba(255, 255, 255, 0.85);
}

.shot {
  height: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
}
</style>
