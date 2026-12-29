import { ChampionPageLoading } from '@/components/champion/champion-page-loading'

// Fix T: shown straight away when moving between Champion pages, in the
// Champion design (portal redesign, step 3).
// Kept at this level on purpose — a loading.tsx inside a section that has an
// @modal slot would also wrap the pop-up and flash this full-page loader.
export default function ChampionLoading() {
  return <ChampionPageLoading />
}
