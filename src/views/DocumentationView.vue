<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHero from '@/components/PageHero.vue'
import ListSearch from '@/components/ListSearch.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import { DOCS } from '@/docs'
import { searchDocs, type DocHit } from '@/utils/docs'

/**
 * Documentation de l'application (guide utilisateur), réservée aux administrateurs pour le moment.
 * Pages dans `src/docs/*.md` ; adresse : /documentation?page=devis#devis--creer-un-devis
 */
const route = useRoute()
const router = useRouter()

const query = ref('')
const hits = computed(() => searchDocs(DOCS, query.value))
const searching = computed(() => query.value.trim().length > 0)

const current = computed(() => DOCS.find((p) => p.slug === route.query.page) ?? DOCS[0] ?? null)

function openPage(slug: string, anchor?: string) {
  query.value = ''
  void router.push({ query: { page: slug }, hash: anchor ? `#${anchor}` : '' })
}

function openHit(hit: DocHit) {
  openPage(hit.page.slug, hit.section?.id)
}

async function scrollToHash() {
  await nextTick()
  const id = route.hash.replace(/^#/, '')
  const el = id ? document.getElementById(decodeURIComponent(id)) : null
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.classList.add('flash')
    setTimeout(() => el.classList.remove('flash'), 1600)
  } else if (!searching.value) {
    window.scrollTo({ top: 0 })
  }
}

watch(() => [route.query.page, route.hash], scrollToHash, { immediate: true })
</script>

<template>
  <div class="page">
    <PageHero title="Documentation" subtitle="Guide d'utilisation de Dash4, mis à jour avec l'application." icon="pi pi-book">
      <template #actions>
        <ListSearch v-model="query" placeholder="Rechercher dans la documentation…" />
      </template>
    </PageHero>

    <div class="docs">
      <nav class="docs-nav" aria-label="Sommaire de la documentation">
        <ul>
          <li v-for="p in DOCS" :key="p.slug">
            <a
              :href="`/documentation?page=${p.slug}`"
              :class="{ active: !searching && current?.slug === p.slug }"
              @click.prevent="openPage(p.slug)"
            >{{ p.title }}</a>
            <ul v-if="!searching && current?.slug === p.slug && p.sections.length" class="docs-subnav">
              <li v-for="s in p.sections" :key="s.id">
                <a :href="`#${s.id}`" @click.prevent="openPage(p.slug, s.id)">{{ s.title }}</a>
              </li>
            </ul>
          </li>
        </ul>
      </nav>

      <section class="docs-body">
        <template v-if="searching">
          <p class="muted">{{ hits.length ? `${hits.length} résultat${hits.length > 1 ? 's' : ''}` : 'Aucun résultat.' }}</p>
          <ul class="hits">
            <li v-for="h in hits" :key="h.section?.id ?? h.page.slug">
              <button type="button" class="hit" @click="openHit(h)">
                <span class="hit-path">
                  {{ h.page.title }}<template v-if="h.section"> › <strong>{{ h.section.title }}</strong></template>
                </span>
                <span class="hit-text">
                  <template v-for="(part, i) in h.snippet" :key="i"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
                </span>
              </button>
            </li>
          </ul>
        </template>

        <article v-else-if="current" class="doc-page">
          <h1>{{ current.title }}</h1>
          <MarkdownView :text="current.intro" />
          <section v-for="s in current.sections" :id="s.id" :key="s.id" class="doc-section">
            <h2>{{ s.title }}</h2>
            <MarkdownView :text="s.body" />
          </section>
        </article>
      </section>
    </div>
  </div>
</template>

<style scoped>
.docs {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}
@media (max-width: 900px) {
  .docs {
    grid-template-columns: minmax(0, 1fr);
  }
}
.docs-nav {
  position: sticky;
  top: 1rem;
  max-height: calc(100vh - 2rem);
  overflow-y: auto;
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 12px;
  background: var(--p-content-background);
}
.docs-nav ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.docs-nav a {
  display: block;
  padding: 0.35rem 0.6rem;
  border-radius: 8px;
  color: inherit;
  text-decoration: none;
}
.docs-nav a:hover {
  background: var(--p-content-hover-background);
}
.docs-nav a.active {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
  font-weight: 600;
}
.docs-subnav {
  margin: 0.15rem 0 0.4rem 0.75rem !important;
  border-left: 2px solid var(--p-content-border-color);
}
.docs-subnav a {
  font-size: 0.875rem;
  padding: 0.25rem 0.6rem;
  color: var(--p-text-muted-color);
}
.docs-body {
  min-width: 0;
}
.doc-page {
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 12px;
  background: var(--p-content-background);
  line-height: 1.6;
}
.doc-page > h1 {
  margin: 0 0 0.75rem;
  font-size: 1.5rem;
}
.doc-section {
  scroll-margin-top: 1rem;
  margin-top: 1.25rem;
  padding: 0.5rem;
  margin-left: -0.5rem;
  margin-right: -0.5rem;
  border-radius: 8px;
  transition: background 0.6s;
}
.doc-section.flash {
  background: var(--p-highlight-background);
}
.doc-section h2 {
  margin: 0 0 0.4rem;
  font-size: 1.15rem;
  color: var(--p-primary-color);
}
.hits {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}
.hit {
  display: grid;
  gap: 0.25rem;
  width: 100%;
  text-align: left;
  padding: 0.75rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.hit:hover,
.hit:focus-visible {
  border-color: var(--p-primary-color);
}
.hit-path {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}
.hit-path strong {
  color: var(--p-text-color);
}
.hit-text mark {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
  border-radius: 3px;
  padding: 0 1px;
}
</style>
