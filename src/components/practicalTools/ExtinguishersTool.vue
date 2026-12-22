<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  EXTINGUISHERS,
  EXTINGUISHER_FIT_LABELS,
  EXTINGUISHER_REMINDERS,
  EXTINGUISHER_STEPS,
  FIRE_CLASSES,
  extinguishersFor,
  type ExtinguisherFit,
  type FireClassKey,
} from '@dash4/shared'

/** Fiche de référence : quel extincteur pour quel feu, comment l'utiliser, rappels de sécurité. */
const selected = ref<FireClassKey>('A')
const fireClass = computed(() => FIRE_CLASSES.find((c) => c.key === selected.value)!)
const ranked = computed(() => extinguishersFor(selected.value))
const FIT_ICON: Record<ExtinguisherFit, string> = { yes: 'pi pi-check-circle', limited: 'pi pi-exclamation-circle', no: 'pi pi-ban' }
</script>

<template>
  <div class="ext">
    <section>
      <h2>Quel feu ?</h2>
      <div class="classes" role="radiogroup" aria-label="Classe de feu">
        <button
          v-for="c in FIRE_CLASSES"
          :key="c.key"
          type="button"
          role="radio"
          :aria-checked="selected === c.key"
          class="class"
          :class="{ active: selected === c.key }"
          :style="{ '--c': c.color, '--t': c.textColor }"
          @click="selected = c.key"
        >
          <span class="badge">{{ c.label }}</span>
          <span class="cname">{{ c.name }}</span>
          <small>{{ c.examples }}</small>
        </button>
      </div>
    </section>

    <section aria-live="polite">
      <h2>
        Extincteurs pour un feu
        <span class="badge inline" :style="{ '--c': fireClass.color, '--t': fireClass.textColor }">{{ fireClass.label }}</span>
        {{ fireClass.name.toLowerCase() }}
      </h2>
      <div class="cards">
        <article v-for="r in ranked" :key="r.extinguisher.key" class="card" :class="r.fit">
          <header :style="{ borderColor: r.extinguisher.color }">
            <strong>{{ r.extinguisher.name }}</strong>
            <span class="fit"><i :class="FIT_ICON[r.fit]" aria-hidden="true" /> {{ EXTINGUISHER_FIT_LABELS[r.fit] }}</span>
          </header>
          <p v-if="r.note" class="note">{{ r.note }}</p>
          <p class="muted small">Agent : {{ r.extinguisher.agent }}</p>
          <div class="chips">
            <span
              v-for="c in FIRE_CLASSES.filter((fc) => r.extinguisher.fit[fc.key] !== 'no')"
              :key="c.key"
              class="badge mini"
              :class="{ dim: r.extinguisher.fit[c.key] === 'limited' }"
              :style="{ '--c': c.color, '--t': c.textColor }"
              :title="r.extinguisher.fit[c.key] === 'limited' ? 'Avec réserve' : 'Adapté'"
            >{{ c.label }}</span>
          </div>
          <ul class="pros">
            <li v-for="p in r.extinguisher.pros" :key="p"><i class="pi pi-check" aria-hidden="true" /> {{ p }}</li>
          </ul>
          <ul class="cons">
            <li v-for="p in r.extinguisher.cons" :key="p"><i class="pi pi-times" aria-hidden="true" /> {{ p }}</li>
          </ul>
          <p class="muted small">Où : {{ r.extinguisher.where }}</p>
        </article>
      </div>
    </section>

    <section>
      <h2>Tableau récapitulatif</h2>
      <div class="table-wrap">
        <table class="matrix">
          <thead>
            <tr>
              <th>Extincteur</th>
              <th v-for="c in FIRE_CLASSES" :key="c.key" :title="c.name">
                <span class="badge mini" :style="{ '--c': c.color, '--t': c.textColor }">{{ c.label }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in EXTINGUISHERS" :key="e.key">
              <td>{{ e.name }}</td>
              <td v-for="c in FIRE_CLASSES" :key="c.key" class="cell" :class="e.fit[c.key]" :title="e.notes[c.key] ?? EXTINGUISHER_FIT_LABELS[e.fit[c.key]]">
                <i :class="FIT_ICON[e.fit[c.key]]" :aria-label="EXTINGUISHER_FIT_LABELS[e.fit[c.key]]" role="img" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted small">Toujours se fier à l'étiquette de l'appareil : elle indique les classes de feu et la limite d'utilisation sur l'électricité.</p>
    </section>

    <div class="two">
      <section>
        <h2>Utiliser un extincteur</h2>
        <ol class="steps">
          <li v-for="(s, i) in EXTINGUISHER_STEPS" :key="s.title">
            <span class="num">{{ i + 1 }}</span>
            <div><strong>{{ s.title }}</strong><p>{{ s.text }}</p></div>
          </li>
        </ol>
      </section>
      <section>
        <h2>Rappels de sécurité</h2>
        <ul class="reminders">
          <li v-for="r in EXTINGUISHER_REMINDERS" :key="r"><i class="pi pi-shield" aria-hidden="true" /> {{ r }}</li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ext {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

h2 {
  font-size: 1.05rem;
  margin: 0 0 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.classes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.6rem;
}

.class {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.3rem;
  padding: 0.75rem;
  border: 2px solid var(--p-content-border-color);
  border-radius: 0.6rem;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.class.active {
  border-color: var(--c);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 25%, transparent);
}

.class small {
  color: var(--p-text-muted-color);
  font-size: 0.78rem;
}

.cname {
  font-weight: 600;
}

.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  height: 2rem;
  padding: 0 0.4rem;
  border-radius: 0.4rem;
  background: var(--c);
  color: var(--t);
  font-weight: 800;
  font-size: 1.05rem;
}

.badge.inline {
  min-width: 1.6rem;
  height: 1.6rem;
  font-size: 0.9rem;
}

.badge.mini {
  min-width: 1.5rem;
  height: 1.5rem;
  font-size: 0.8rem;
}

.badge.dim {
  opacity: 0.45;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 0.75rem;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.9rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.6rem;
  background: var(--p-content-background);
}

.card.no {
  opacity: 0.6;
}

.card header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
  border-left: 4px solid;
  padding-left: 0.5rem;
}

.fit {
  white-space: nowrap;
  font-size: 0.85rem;
  font-weight: 600;
}

.card.yes .fit {
  color: #15803d;
}

.card.limited .fit {
  color: #b45309;
}

.card.no .fit {
  color: #b91c1c;
}

.note {
  margin: 0;
  padding: 0.5rem 0.6rem;
  border-radius: 0.4rem;
  background: color-mix(in srgb, #f59e0b 14%, transparent);
  font-size: 0.88rem;
}

.chips {
  display: flex;
  gap: 0.3rem;
}

.pros,
.cons,
.reminders {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.25rem;
  font-size: 0.9rem;
}

.pros i {
  color: #15803d;
}

.cons i {
  color: #b91c1c;
}

.card p {
  margin: 0;
}

.table-wrap {
  overflow-x: auto;
}

.matrix {
  border-collapse: collapse;
  min-width: 560px;
  width: 100%;
}

.matrix th,
.matrix td {
  border-bottom: 1px solid var(--p-content-border-color);
  padding: 0.5rem;
  text-align: center;
}

.matrix td:first-child,
.matrix th:first-child {
  text-align: left;
}

.cell.yes {
  color: #15803d;
}

.cell.limited {
  color: #b45309;
}

.cell.no {
  color: #b91c1c;
}

.two {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1.5rem;
}

.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.6rem;
}

.steps li {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
}

.steps p {
  margin: 0.15rem 0 0;
  font-size: 0.9rem;
}

.num {
  flex: none;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  background: #dc2626;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.reminders i {
  color: var(--p-primary-color);
}
</style>
