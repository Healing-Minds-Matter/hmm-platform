'use client'

// Which look the certificate panels' pop-ups use ('classic' or 'hmm'), set
// once by the panel so each form doesn't need a theme prop.
import { createContext, useContext } from 'react'
import { formKit, type CertTheme, type FormKit } from '@/components/certifications/cert-ui'

const CertThemeContext = createContext<CertTheme>('classic')

export const CertThemeProvider = CertThemeContext.Provider

export function useCertTheme(): CertTheme {
  return useContext(CertThemeContext)
}

export function useFormKit(): FormKit {
  return formKit(useCertTheme())
}
