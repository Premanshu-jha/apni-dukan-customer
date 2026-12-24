/*
 * A page for trying the cards on a phone and for the screenshot tests: /cards-test, only in development and test
 * builds. Nothing in the app links to it, and it talks to no server.
 *   ?design=1&lang=te&kind=men&photo=portrait&name=long&text=…&ai=1&width=320     one card
 *   &picture=card|status                                                          also the picture file
 *   no design: every design
 */
import { useState } from 'react'
import { cardPicture, type PictureShape } from './picture'
import { defaultLine, designName, DESIGNS } from './rules'
import { SalonCard } from './SalonCard'
import { samplePhoto, SAMPLES, type Sample } from './samples'
import { DESIGN, type CardPrice, type CardInput, type CardLang, type CardSalonKind, type LineId } from './types'

const SALONS: Record<'en' | 'te', Record<CardSalonKind, [string, string, string[]]>> = {
  en: {
    men: ['New Look Hair Studio', 'Kondapur, Hyderabad', ['Haircut', 'Beard trim']],
    parlour: ['Kavya Beauty Parlour', 'Kondapur, Hyderabad', ['Facial', 'Haircut', 'Hair spa']],
    premium: ['Nila Salon', 'Kothaguda', []],
    unisex: ['Asha Unisex Salon', 'Madhapur, Hyderabad', []],
    spa: ['Shanti Spa', 'Gachibowli', []],
  },
  te: {
    men: ['న్యూ లుక్ హెయిర్ స్టూడియో', 'కొండాపూర్, హైదరాబాద్', ['హెయిర్‌కట్', 'బియర్డ్ ట్రిమ్']],
    parlour: ['కావ్య బ్యూటీ పార్లర్', 'కొండాపూర్, హైదరాబాద్', ['ఫేషియల్', 'హెయిర్‌కట్', 'హెయిర్ స్పా']],
    premium: ['నీల సెలూన్', 'కొత్తగూడ', []],
    unisex: ['ఆశా యూనిసెక్స్ సెలూన్', 'మాధాపూర్, హైదరాబాద్', []],
    spa: ['శాంతి స్పా', 'గచ్చిబౌలి', []],
  },
}
const PRICES: Record<'en' | 'te', CardPrice[]> = {
  en: [
    { name: 'Haircut', price: '₹200', from: false, icon: 'HAIRCUT' },
    { name: 'Beard trim', price: '₹100', from: false, icon: 'BEARD' },
    { name: 'Hair colour', price: 'from ₹800', from: true, icon: 'HAIR_COLOUR' },
  ],
  te: [
    { name: 'హెయిర్‌కట్', price: '₹200', from: false, icon: 'HAIRCUT' },
    { name: 'బియర్డ్ ట్రిమ్', price: '₹100', from: false, icon: 'BEARD' },
    { name: 'హెయిర్ కలర్', price: '₹800 నుండి', from: true, icon: 'HAIR_COLOUR' },
  ],
}

/* Long names, and names in other scripts, as owners may type them */
const NAMES: Record<string, [string, string]> = {
  long: ['Sri Venkateswara Royal Gents and Ladies Beauty Saloon and Family Spa Centre', 'Sai Baba Temple Road, Nizampet X Roads, Kukatpally Housing Board Colony, Hyderabad'],
  word: ['Srivenkateswaraswamyhairstylesandbeautyzonekukatpally', 'Kukatpally'],
  telugu: ['శ్రీ వెంకటేశ్వర జెంట్స్ అండ్ లేడీస్ బ్యూటీ సెలూన్ మరియు స్పా సెంటర్', 'సాయిబాబా గుడి రోడ్, నిజాంపేట్ క్రాస్ రోడ్స్, హైదరాబాద్'],
  tamil: ['ஸ்ரீ வெங்கடேஸ்வரா ஆண்கள் பெண்கள் அழகு நிலையம்', 'கொண்டாப்பூர், ஹைதராபாத்'],
  hindi: ['श्री वेंकटेश्वर जेंट्स एंड लेडीज़ ब्यूटी सैलून', 'कोंडापुर, हैदराबाद'],
  kannada: ['ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಜೆಂಟ್ಸ್ ಮತ್ತು ಲೇಡೀಸ್ ಬ್ಯೂಟಿ ಸಲೂನ್', 'ಕೊಂಡಾಪುರ, ಹೈದರಾಬಾದ್'],
}

export default function TestPage() {
  const q = new URLSearchParams(window.location.search)
  const lang = (q.get('lang') ?? 'en') as CardLang
  const kind = (q.get('kind') ?? '') as CardSalonKind | ''
  const wanted = q.get('photo') ?? 'landscape'
  const [photo] = useState(() => ((SAMPLES as readonly string[]).includes(wanted) ? samplePhoto(wanted as Sample) : wanted === 'none' ? null : wanted))
  const width = Number(q.get('width') ?? 320)
  const designs = q.get('design') ? [Number(q.get('design'))] : Object.values(DESIGN)

  const cards = designs.map((number): CardInput => {
    const name = designName(number)
    const salonKind: CardSalonKind = kind || (name === 'poster' || name === 'chair' || name === 'poles' ? 'men' : name === 'quiet' || name === 'gold' ? 'premium' : name === 'marigold' ? 'men' : 'parlour')
    const [salon, area, services] = SALONS[lang === 'te' ? 'te' : 'en'][salonKind]
    const other = NAMES[q.get('name') ?? '']
    return {
      design: number,
      lang,
      salon: other?.[0] ?? salon,
      area: other?.[1] ?? area,
      line: (q.get('line') as LineId | null) ?? (name === 'own' ? null : defaultLine(name, salonKind, { services: services.length })),
      text: q.get('text'),
      services,
      photo,
      ai: q.get('ai') === '1',
      occasion: name === 'salon' || name === 'prices' ? 'new' : DESIGNS[salonKind].birthday.includes(name as never) ? 'birthday' : 'visit',
      salonKind,
      prices: PRICES[lang === 'te' ? 'te' : 'en'],
    }
  })

  return (
    <main className="h-full overflow-auto p-4">
      <h1 className="sr-only">Salon cards</h1>
      <div className="flex flex-wrap gap-4">
        {cards.map((card) => (
          <div key={card.design} data-test-card={card.design} style={{ width }}>
            <SalonCard card={card} />
            {q.get('picture') && <Made card={card} shape={q.get('picture') as PictureShape} />}
          </div>
        ))}
      </div>
    </main>
  )
}

/* Made at a tap, so a test can cut the internet first */
function Made({ card, shape }: { card: CardInput; shape: PictureShape }) {
  const [made, setMade] = useState<{ url?: string; ms?: number; failed?: string; busy?: boolean }>({})
  const make = () => {
    setMade({ busy: true })
    const from = performance.now()
    cardPicture(card, shape).then(
      (blob) => setMade({ url: URL.createObjectURL(blob), ms: Math.round(performance.now() - from) }),
      (error: unknown) => setMade({ failed: String(error) }),
    )
  }
  return (
    <>
      <button type="button" onClick={make} disabled={made.busy} className="mt-2 min-h-12 w-full rounded-xl border border-line bg-raised px-5 text-ink">
        Make the picture
      </button>
      {made.failed && <p role="alert">{made.failed}</p>}
      {made.url && (
        <>
          <img data-picture src={made.url} alt="The picture file" className="mt-2 block h-auto w-full" />
          <p className="text-sm text-muted">{made.ms} ms</p>
        </>
      )}
    </>
  )
}
