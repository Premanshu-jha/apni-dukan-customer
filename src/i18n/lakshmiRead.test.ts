import { describe, expect, it } from 'vitest'

// Lakshmi's corrected words of 26 December 2026 (her second read), put in by script. A later wording change updates them here.
const read: Record<string, Record<string, unknown>> = {
  "hi": {
    "home": {
      "chipsLabel": "कहाँ खोजें?"
    },
    "list": {
      "outside": {
        "one": "और {count} शहर के ज़रा बाहर।",
        "other": "और {count} शहर के ज़रा बाहर।"
      },
      "outsideMore": "और भी कुछ शहर के ज़रा बाहर।"
    },
    "look": {
      "showNone": "इन फ़िल्टर में कोई सैलून नहीं"
    },
    "barber": {
      "saysYesText": "{salon} का कहना है कि मैंने {name} से सर्विस लेने के लिए हाँ कहा था। यह सही नहीं है: "
    }
  },
  "te": {
    "way": {
      "beta": "ఈ దారిలో కొన్ని ఫుట్‌పాత్‌లు లేదా టూ వీలర్ దారులు మిస్ అయి ఉండవచ్చు. వెళ్లేటప్పుడు రోడ్డు చూసుకోండి."
    },
    "barber": {
      "saysYesText": "{name} నాకు సర్వీస్ చేయడానికి నేను ఒప్పుకున్నానని {salon} చెబుతోంది. అది నిజం కాదు: "
    }
  },
  "ta": {
    "list": {
      "outside": {
        "one": "இதற்குச் சற்று வெளியே இன்னும் {count}.",
        "other": "இதற்குச் சற்று வெளியே இன்னும் {count}."
      }
    },
    "barber": {
      "saysYesText": "{name} எனக்குச் சேவை செய்ய நான் சம்மதித்ததாக {salon} சொல்கிறது. அது சரியில்லை: "
    }
  },
  "kn": {
    "barber": {
      "onlyOther": "{name} ಅವರಿಗೆ ಈಗ ಇಲ್ಲಿ ಇದನ್ನು ಮಾಡಲು ಆಗುವುದಿಲ್ಲ. {now} ಅವರಿಗೆ ಆಗುತ್ತದೆ.",
      "saysYesText": "{name} ನನಗೆ ಸೇವೆ ಮಾಡಲು ನಾನು ಒಪ್ಪಿದ್ದೇನೆ ಎಂದು {salon} ಹೇಳುತ್ತಿದೆ. ಅದು ಸರಿಯಲ್ಲ: "
    },
    "lost": {
      "tooEarly": "ಇದನ್ನು {time} ರಿಂದ ಕಳುಹಿಸಬಹುದು."
    }
  },
  "mr": {
    "list": {
      "outside": {
        "one": "आणि शहराच्या जरा बाहेर आणखी {count}.",
        "other": "आणि शहराच्या जरा बाहेर आणखी {count}."
      },
      "outsideMore": "आणि शहराच्या जरा बाहेर आणखी काही."
    },
    "look": {
      "showNone": "या फिल्टरमध्ये सलून नाही"
    },
    "way": {
      "mapAria": "{salon} कडे जाणाऱ्या रस्त्याचा नकाशा"
    },
    "barber": {
      "onlyOther": "{name} आता इथे हे करू शकत नाहीत. {now} करू शकतात.",
      "saysYesText": "{name} मला सेवा देतील याला मी होकार दिला, असे {salon} म्हणते. हे बरोबर नाही: "
    }
  }
}

const files = import.meta.glob<Record<string, unknown>>('./{hi,te,ta,kn,mr}/*.json', { eager: true, import: 'default' })

describe("Lakshmi's corrected words are the ones shown", () => {
  for (const [lang, spaces] of Object.entries(read)) {
    for (const [ns, words] of Object.entries(spaces)) {
      it(`${lang} ${ns}`, () => expect(files[`./${lang}/${ns}.json`]).toMatchObject(words as object))
    }
  }
})
