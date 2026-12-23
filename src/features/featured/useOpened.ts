import { useLocation, useNavigate, useSearchParams } from 'react-router'

/**
 * The opened ad lies over Home or "See all" and is in the address (?ad=), so Back closes it and the list is where it
 * was; coming back from the salon's page opens it again, and closing it then puts the list back where she left it.
 */
export function useOpenedAd() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const state = useLocation().state as { adAt?: number } | null
  const id = params.get('ad')
  const open = (ad: string) => {
    const next = new URLSearchParams(params)
    next.set('ad', ad)
    setParams(next, { state: { adAt: window.scrollY } })
  }
  const close = () => {
    const at = state?.adAt
    if (at === undefined) {
      const next = new URLSearchParams(params)
      next.delete('ad')
      setParams(next, { replace: true })
      return
    }
    navigate(-1)
    // Only needed when the list was drawn again meanwhile (she went on to the salon's page and came back)
    window.setTimeout(() => window.scrollTo(0, at), 50)
  }
  return { id, open, close }
}
