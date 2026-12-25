export const useLanguageSwitch = () => {
  const languageSwitch = useState('languageSwitch', () => null)

  const showLanguageSwitch = (from, to, name) => {
    languageSwitch.value = { from, to, name, id: Date.now() }
  }

  const hideLanguageSwitch = () => {
    languageSwitch.value = null
  }

  return { languageSwitch, showLanguageSwitch, hideLanguageSwitch }
}
