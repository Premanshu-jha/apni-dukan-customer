import { describe, expect, it } from 'vitest'

// Lakshmi's corrected words of 26 December 2026 (her second and third reads), put in by script. A later wording change updates them here.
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
    },
    "lost": {
      "moveOnce": "आप इसका समय एक बार बदल सकते हैं।",
      "cancelAfterMove": "आपने इस बुकिंग का समय देर से बदला था, इसलिए यह देर से कैंसल माना जाएगा। बहुत बार देर से कैंसल करने या बुकिंग छोड़ने पर कुछ समय के लिए आपकी बुकिंग रुक सकती है।"
    }
  },
  "te": {
    "way": {
      "beta": "ఈ దారిలో కొన్ని ఫుట్‌పాత్‌లు లేదా టూ వీలర్ దారులు మిస్ అయి ఉండవచ్చు. వెళ్లేటప్పుడు రోడ్డు చూసుకోండి."
    },
    "barber": {
      "saysYesText": "{name} నాకు సర్వీస్ చేయడానికి నేను ఒప్పుకున్నానని {salon} చెబుతోంది. అది నిజం కాదు: "
    },
    "lost": {
      "cancelAfterMove": "మీరు ఈ బుకింగ్ టైమ్‌ని ఆలస్యంగా మార్చారు, అందుకే ఇది ఆలస్యంగా క్యాన్సిల్ చేసినట్టు లెక్క. ఆలస్యంగా క్యాన్సిల్ చేయడం లేదా బుకింగ్‌లు మిస్ చేయడం ఎక్కువైతే, కొంతకాలం బుక్ చేయలేరు."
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
    },
    "lost": {
      "cancelAfterMove": "இந்த புக்கிங்கைத் தாமதமாக மாற்றினீர்கள்; அதனால் இது தாமதமான ரத்தாகக் கணக்கிடப்படும். தாமதமான ரத்துகளோ வராமல் போன புக்கிங்களோ அதிகமானால், சில காலம் புக் செய்ய முடியாமல் போகலாம்."
    }
  },
  "kn": {
    "barber": {
      "onlyOther": "{name} ಅವರಿಗೆ ಈಗ ಇಲ್ಲಿ ಇದನ್ನು ಮಾಡಲು ಆಗುವುದಿಲ್ಲ. {now} ಅವರಿಗೆ ಆಗುತ್ತದೆ.",
      "saysYesText": "{name} ನನಗೆ ಸೇವೆ ಮಾಡಲು ನಾನು ಒಪ್ಪಿದ್ದೇನೆ ಎಂದು {salon} ಹೇಳುತ್ತಿದೆ. ಅದು ಸರಿಯಲ್ಲ: "
    },
    "lost": {
      "tooEarly": "ಇದನ್ನು {time} ರಿಂದ ಕಳುಹಿಸಬಹುದು.",
      "notCounted": "ಇದು ತಪ್ಪಿದೆ ಎಂದು ಎಣಿಕೆಯಾಗುವುದಿಲ್ಲ.",
      "cancelAfterMove": "ನೀವು ಈ ಬುಕಿಂಗ್ ಸಮಯವನ್ನು ತಡವಾಗಿ ಬದಲಾಯಿಸಿದ್ದೀರಿ, ಹಾಗಾಗಿ ಇದು ತಡವಾಗಿ ರದ್ದು ಮಾಡಿದ್ದು ಎಂದು ಲೆಕ್ಕ. ತುಂಬಾ ಸಲ ತಡವಾಗಿ ರದ್ದು ಮಾಡಿದರೆ ಅಥವಾ ಬುಕಿಂಗ್ ತಪ್ಪಿಸಿದರೆ, ಸ್ವಲ್ಪ ದಿನ ನಿಮಗೆ ಬುಕ್ ಮಾಡಲು ಆಗದಿರಬಹುದು."
    },
    "notifications": {
      "typeCANT_FIND_NOT_COUNTED": "ತಪ್ಪಿದ್ದೆಂದು ಎಣಿಸಿಲ್ಲ"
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
    },
    "lost": {
      "cancelAfterMove": "तुम्ही हे बुकिंग उशिरा हलवले होते, म्हणून हे उशिरा रद्द केलेले मानले जाईल. खूप वेळा उशिरा रद्द केले किंवा बुकिंग चुकवले, तर काही काळ तुम्हाला बुकिंग करता येणार नाही."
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
