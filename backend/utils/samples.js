import languages from '../../languages.json' with { type: 'json' };

// Fixed examples for local UI work. These are not machine translations.
const samples = {
    ja: ['しかたがない', 'It can’t be helped', '雨だから仕方がない。', 'It’s raining, so it can’t be helped.'],
    zh: ['nǐ hǎo', 'Hello', '你好，很高兴认识你。', 'Hello, nice to meet you.'],
    yue: ['do1 ze6', 'Thank you', '多謝你嘅禮物。', 'Thank you for your gift.'],
    ko: ['annyeonghaseyo', 'Hello', '안녕하세요, 반갑습니다.', 'Hello, nice to meet you.'],
    es: ['/ˈola/', 'Hello', 'Hola, ¿cómo estás?', 'Hello, how are you?'],
    fr: ['/bɔ̃.ʒuʁ/', 'Hello', 'Bonjour, comment allez-vous ?', 'Hello, how are you?'],
    de: ['/haˈloː/', 'Hello', 'Hallo, wie geht es dir?', 'Hello, how are you?'],
    en: ['/həˈloʊ/', 'A greeting', 'Hello, everyone!', 'Hello, everyone!'],
    pt: ['/oˈla/', 'Hello', 'Olá, tudo bem?', 'Hello, how are you?'],
    it: ['/ˈtʃao/', 'Hello', 'Ciao, come stai?', 'Hello, how are you?']
};

export function sampleFor(expression, sentence, settings) {
    const language = settings.learning === 'auto'
        ? Object.keys(samples).find(code => languages[code].sample === expression) : settings.learning;
    if (!samples[language] || languages[language].sample !== expression) return null;
    const [phonetic, meaning, example, translation] = samples[language];
    const reading = settings.reading === 'none' ? '' :
        settings.reading === 'hangul' && language === 'ko' ? expression :
        settings.reading === 'ipa' && languages[language].reading !== 'IPA' ? '' : phonetic;
    return { mock: true, language, card: {
        reading, meaning, partOfSpeech: 'Expression', sentence: sentence || example,
        translation: sentence && sentence !== example ? '' : translation
    } };
}
