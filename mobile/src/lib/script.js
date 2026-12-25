import { real } from './type';

/**
 * Tamil and Hindi letters. The app's own fonts only have Latin ones, so a text with other letters in it is
 * written in a font that goes with them: heavy where the original is heavy, round where it is round. That is
 * decided by the text and not by the language of the app, so a player called அருண் looks right in English too.
 */
const TAMIL = /[\u0b80-\u0bff]/;
const HINDI = /[\u0900-\u097f]/;

/** 'ta', 'hi', or null for everything the app's own fonts can write. */
export const scriptOf = (text) => (TAMIL.test(text) ? 'ta' : HINDI.test(text) ? 'hi' : null);

/**
 * The font that takes over, and how large it is next to the original: Tamil words are long and its letters
 * are wide, and a condensed font has none to match in either script.
 */
const FOR = {
  NunitoSans_500Medium: [['Catamaran_500Medium', 0.96], ['Poppins_500Medium', 0.93]],
  NunitoSans_600SemiBold: [['Catamaran_600SemiBold', 0.96], ['Poppins_500Medium', 0.93]],
  NunitoSans_700Bold: [['Catamaran_700Bold', 0.94], ['Poppins_600SemiBold', 0.92]],
  NunitoSans_800ExtraBold: [['Catamaran_800ExtraBold', 0.92], ['Poppins_700Bold', 0.92]],
  Outfit_600SemiBold: [['Catamaran_700Bold', 0.92], ['Poppins_600SemiBold', 0.92]],
  Outfit_700Bold: [['Catamaran_800ExtraBold', 0.91], ['Poppins_600SemiBold', 0.92]],
  Outfit_800ExtraBold: [['Catamaran_800ExtraBold', 0.91], ['Poppins_700Bold', 0.92]],
  Outfit_900Black: [['Catamaran_900Black', 0.91], ['Poppins_800ExtraBold', 0.91]],
};
const PLAIN = [['Catamaran_600SemiBold', 0.96], ['Poppins_500Medium', 0.93]];
/** [the font that takes over, how large it is next to the size that was asked for] */
function stand(family, script) {
  const [name, tight] = real(family);
  const [font, size] = (FOR[name] ?? PLAIN)[script === 'ta' ? 0 : 1];
  return [font, size * tight];
}

/**
 * A style as it has to be for this text. `style` is flat. Signs above and below the letters need a taller line, and
 * letters that hang together can't be spaced out. A coloured word inside a sentence has no size of its own: it
 * takes that of the sentence, so nothing is said about it here either.
 */
export function dress(style, script) {
  const [fontFamily, size] = stand(style.fontFamily, script);
  const fontSize = style.fontSize && style.fontSize * size;
  return {
    ...style,
    ...((style.fontFamily || style.fontSize) && { fontFamily }),
    ...(fontSize && { fontSize, lineHeight: Math.max(style.lineHeight ?? 0, Math.round(fontSize * (style.lineHeight ? 1.34 : 1.4))) }),
    letterSpacing: 0,
  };
}

/* ---------- how wide a letter is, in parts of the font size. Measured from Catamaran and Poppins; the other fonts are a little narrower. */
const table = (rows) => new Map(Object.entries(rows).flatMap(([w, letters]) => [...letters].map((ch) => [ch, w / 100])));
const WIDTHS = {
  ta: table({ 0: 'ஂீ்', 30: 'ி', 35: 'ு', 45: 'ூ', 70: 'ஃசராே', 75: 'கடப', 80: 'ஈஐஜதந', 85: 'ஒஓெௐ', 90: 'எஏமறழ', 95: 'ய', 100: 'உ', 105: 'இங', 110: 'அலவ', 115: 'ஶ', 125: 'ளௗ', 130: 'ஆஞை', 135: 'ன', 140: 'ஸோ', 145: 'ஷ', 155: 'ொ', 160: 'ஊ', 170: 'ஹ', 180: 'ண', 210: 'ஔௌ' }),
  hi: table({ 0: 'ँं़ुूृॄॅेै्ॢॣ', 25: 'ः', 30: 'ािीॉोौ।ॱ', 35: '१', 45: 'ॽ', 50: 'ऀऺऻॆॊॎॏ॒॑॓॔ॕॖॗ॰ॸ', 55: 'उऎडरऱड़॥२७ॻॾॿ', 60: 'इईदहऽ३ॺ', 65: 'ऍएऐटठढपवढ़०४५६८९', 70: 'घङतधबषॼ', 75: 'ऄचयय़ॳॶॷॹ', 80: 'गछथनऩमग़', 85: 'अऊजझञभशसज़ॲ', 90: 'ऌणलॡ', 95: 'खख़', 100: 'ऒकफळऴक़फ़ॠॴॵ', 105: 'ऋॐ', 115: 'आऑओऔ' }),
};

/** The width of a Tamil or Hindi letter where the original font would be `size` 1, or undefined for any other letter. */
export function letterWidth(ch, family) {
  const script = scriptOf(ch);
  return script ? (WIDTHS[script].get(ch) ?? 0) * stand(family, script)[1] : undefined;
}
