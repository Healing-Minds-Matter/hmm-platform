// The two sets of sign-in pieces, by look. Use as `const ui = AUTH_UI[look]`.
import * as standard from './auth-ui'
import * as champion from './champion-auth-ui'
import type { AuthLook } from './auth-look'

const pick = (set: typeof standard | typeof champion) => ({
  HEADING: set.HEADING,
  INTRO: set.INTRO,
  LABEL: set.LABEL,
  LINK: set.LINK,
  INPUT: set.INPUT,
  PRIMARY: set.PRIMARY,
  Badge: set.Badge,
  Notice: set.Notice,
  FieldBox: set.FieldBox,
  EyeButton: set.EyeButton,
  ResultView: set.ResultView,
})

export const AUTH_UI: Record<AuthLook, ReturnType<typeof pick>> = {
  default: pick(standard),
  champion: pick(champion),
}
