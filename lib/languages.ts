export interface LanguageOption {
  code: string;
  label: string;
  native: string;
  sintelVoice: string;
  shamanVoice: string;
  note?: string;
}

/**
 * 10 Indian languages mapped to verified catalog voices.
 * For Malayalam (ml-IN) and Odia (od-IN), Sarvam's docs specify using a compatible voice
 * with the target language_code.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'hi-IN',
    label: 'Hindi',
    native: 'हिन्दी',
    sintelVoice: 'roopa_hi_narration',
    shamanVoice: 'ashok_hi_character',
  },
  {
    code: 'mr-IN',
    label: 'Marathi',
    native: 'मराठी',
    sintelVoice: 'mrunal_mr_narration',
    shamanVoice: 'mukul_mr_stories',
  },
  {
    code: 'ta-IN',
    label: 'Tamil',
    native: 'தமிழ்',
    sintelVoice: 'gokul_ta_narration',
    shamanVoice: 'aravind_ta_suspense',
  },
  {
    code: 'te-IN',
    label: 'Telugu',
    native: 'తెలుగు',
    sintelVoice: 'kavitha_te_narration',
    shamanVoice: 'tarun_te_narration',
  },
  {
    code: 'kn-IN',
    label: 'Kannada',
    native: 'ಕನ್ನಡ',
    sintelVoice: 'suchitra_kn_narration',
    shamanVoice: 'suchitra_kn_narration',
  },
  {
    code: 'pa-IN',
    label: 'Punjabi',
    native: 'ਪੰਜਾਬੀ',
    sintelVoice: 'harpreet_pa_narration',
    shamanVoice: 'harpreet_pa_narration',
  },
  {
    code: 'bn-IN',
    label: 'Bengali',
    native: 'বাংলা',
    sintelVoice: 'bimal_bn_suspense',
    shamanVoice: 'bimal_bn_suspense',
  },
  {
    code: 'gu-IN',
    label: 'Gujarati',
    native: 'ગુજરાતી',
    sintelVoice: 'roopa_hi_narration',
    shamanVoice: 'ashok_hi_character',
    note: 'Uses cross-lingual catalog voice with gu-IN',
  },
  {
    code: 'ml-IN',
    label: 'Malayalam',
    native: 'മലയാളം',
    sintelVoice: 'roopa_hi_narration',
    shamanVoice: 'ashok_hi_character',
    note: 'Uses cross-lingual catalog voice with ml-IN',
  },
  {
    code: 'od-IN',
    label: 'Odia',
    native: 'ଓଡ଼ିଆ',
    sintelVoice: 'roopa_hi_narration',
    shamanVoice: 'ashok_hi_character',
    note: 'Uses cross-lingual catalog voice with od-IN',
  },
] as const;

export function getLanguageOption(code: string): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}
