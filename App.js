import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  FlatList,
  Platform,
  SafeAreaView,
  StatusBar,
  Animated,
  Easing,
  Pressable,
  Modal,
  Keyboard,
  Dimensions
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { captureRef } from 'react-native-view-shot';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SvgXml } from 'react-native-svg';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const MODEL_CANDIDATES = ['gemini-2.5-flash', 'gemini-2.0-flash'];

const STORAGE_THEME_KEY = '@cheatai_theme_v2';
const STORAGE_LANG_KEY = '@cheatai_lang_v2';

const THEMES = [
  { id: 'cyber_cyan', name: 'Cyber Cyan (Strona)', accent: '#38BDF8', sub: '#94A3B8', border: '#38BDF8', onAccent: '#000000' },
  { id: 'pure_white', name: 'Czysty Biały', accent: '#FFFFFF', sub: '#A3A3A3', border: '#FFFFFF', onAccent: '#000000' },
  { id: 'emerald', name: 'Szmaragdowy', accent: '#22C55E', sub: '#86EFAC', border: '#22C55E', onAccent: '#000000' },
  { id: 'crimson', name: 'Czerwony', accent: '#EF4444', sub: '#FCA5A5', border: '#EF4444', onAccent: '#FFFFFF' }
];

const LANGUAGES = [
  {
    code: 'PL',
    name: 'Polski',
    instruction: 'języku polskim',
    ui: {
      settingsTitle: 'USTAWIENIA',
      backLabel: 'Wróć',
      themeSection: 'Kolor interfejsu',
      langSection: 'Język odpowiedzi AI',
      emptyTitle: 'CHEAT AI',
      emptySub: 'Kliknij CAM lub IMG — bez pisania od razu rozwiąże zadanie ze zdjęcia.\nJeśli zadanie wymaga wykresu, narysuje go z podpisanymi osiami X i Y pod odpowiedzią.',
      placeholder: 'Wpisz pytanie (Enter wysyła)...',
      analyzing: 'ROZWIĄZYWANIE...',
      photoLabel: 'Zdjęcie zadania',
      errorText: 'Błąd połączenia z AI — spróbuj ponownie.',
      chartHint: 'DOTKNIJ WYKRES, ABY POWIĘKSZYĆ LUB ZAPISAĆ',
      photoHint: 'Dotknij, aby powiększyć',
      saveBtn: 'ZAPISZ DO GALERII',
      savedOk: 'Zapisano w galerii',
      savedErr: 'Brak uprawnień do zapisu',
      camHint: 'DOTKNIJ SPUST — ZDJĘCIE OD RAZU LECI DO AI',
      camSending: 'WYSYŁANIE...'
    }
  },
  {
    code: 'EN',
    name: 'English',
    instruction: 'języku angielskim (English)',
    ui: {
      settingsTitle: 'SETTINGS',
      backLabel: 'Back',
      themeSection: 'Interface theme',
      langSection: 'AI response language',
      emptyTitle: 'CHEAT AI',
      emptySub: 'Tap CAM or IMG — solves photo tasks immediately without typing.\nIf a task asks for a graph, it draws labeled X/Y axes right below the answer.',
      placeholder: 'Type a question (Enter sends)...',
      analyzing: 'SOLVING...',
      photoLabel: 'Task photo',
      errorText: 'AI connection error — try again.',
      chartHint: 'TAP GRAPH TO ZOOM OR SAVE',
      photoHint: 'Tap to zoom',
      saveBtn: 'SAVE TO GALLERY',
      savedOk: 'Saved to gallery',
      savedErr: 'Save permission denied',
      camHint: 'TAP SHUTTER — SENDS STRAIGHT TO AI',
      camSending: 'SENDING...'
    }
  }
];

const CHART_KEYWORDS =
  /(narysuj|namaluj|naszkicuj|rozrysuj|wyrysuj|wykres|schemat|obw[oó]d|rysunek|diagram|uk[łl]ad\s+wsp[oó][łl]rz[ęe]dnych|o[śs]\s+liczbow|zale[żz]no[śs][ćc]\s+.*od|draw|sketch|plot|graph|diagram|circuit)/i;

const buildSystemInstruction = (langObj, allowChart) =>
  `Jesteś CHEAT AI — ultraszybkim asystentem na sprawdziany, kartkówki i testy. Odpowiadaj w ${langObj.instruction}. ` +
  `ZASADY ODPOWIEDZI: ` +
  `1. Odpowiadaj maksymalnie krótko, konkretnie i bez lania wody. ` +
  `2. Test wyboru (ABCD): podaj numer pytania i poprawną literę (np. 1. B) + 1 krótkie zdanie dlaczego. ` +
  `3. Zadania rachunkowe: podaj wynik i max 3 krótkie kroki obliczeń. ` +
  `4. Luki / uzupełnianie: podaj same odpowiedzi po kolei. ` +
  `5. Jeśli użytkownik wysłał samo zdjęcie bez tekstu, sam odczytaj wszystkie zadania ze zdjęcia i od razu je rozwiąż. ` +
  (allowChart
    ? `6. WYKRESY I RYSUNKI (SVG): Gdy zadanie wymaga wykresu, zależności lub schematu, wygeneruj czytelny kod <svg viewBox="0 0 360 300" xmlns="http://www.w3.org/2000/svg"><rect width="360" height="300" fill="#FFFFFF"/>...</svg>. ` +
      `STYL WYKRESU (BARDZO WAŻNE): Rysuj na białym tle (#FFFFFF) grubymi czarnymi liniami (stroke="#000000" stroke-width="2.5"). ` +
      `Narysuj oś pionową Y (np. x="52" od y="25" do y="255") oraz oś poziomą X (np. y="255" od x="52" do x="335") ze strzałkami na końcach. ` +
      `OBOWIĄZKOWO podpisz obie osie (np. X i Y albo wielkości z zadania jak t [s], v [m/s]) oraz dodaj wyraźne kreski podziałki na osi X i osi Y wraz z liczbami przy każdej kresce (np. 1, 2, 3, 4 lub 3, 6, 9 — dokładnie zgodnie z danymi z zadania!). ` +
      `Łącz kolejne punkty wykresu prostymi, wyraźnymi odcinkami <line> lub <polyline fill="none" stroke="#000000" stroke-width="3" points="..."/> (dokładnie jak łamany wykres odcinkowy) i zaznacz kluczowe punkty kropkami <circle r="3.5" fill="#000000"/>. `
    : `6. NIE generuj żadnego kodu <svg>, jeśli zadanie nie prosi o wykres ani rysunek. `) +
  `7. Nie używaj składni LaTeX ani znaków $. Używaj zwykłych znaków (×, ·, ÷, √, ², ³, →, ≈).`;

const AUTO_PHOTO_PROMPT =
  'Rozwiąż wszystkie zadania widoczne na zdjęciu szybko i dokładnie. ' +
  'Jeśli którekolwiek zadanie na zdjęciu wymaga narysowania wykresu, zależności na osiach X i Y lub schematu, dodaj pod odpowiedzią kod <svg viewBox="0 0 360 300" xmlns="http://www.w3.org/2000/svg">...</svg> z białym tłem, czarnymi osiami X i Y, kreskami podziałki oraz podpisanymi liczbami na obu osiach.';

const cleanTextFormatting = (text) => {
  if (!text) return '';
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\approx/g, '≈')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1/$2)')
    .replace(/\*\*/g, '')
    .trim();
};

const parseReplyAndSvg = (raw) => {
  if (!raw) return { text: '', svg: null };
  const withoutFences = raw.replace(/```(?:svg|xml|html)?\s*/gi, '').replace(/```/g, '');
  const match = withoutFences.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) {
    return { text: cleanTextFormatting(withoutFences), svg: null };
  }
  let svg = match[0].trim();
  if (!/xmlns=/.test(svg)) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace('<svg', '<svg viewBox="0 0 360 300"');
  }
  const textOnly = cleanTextFormatting(withoutFences.replace(match[0], ''));
  return { text: textOnly, svg };
};

const IntroSplash = ({ theme, onDone }) => {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.88)).current;

  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true
      }).start(onDone);
    }, 650);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View style={[styles.splashOverlay, { opacity }]} pointerEvents="none">
      <Animated.View style={[styles.splashBadge, { borderColor: theme.accent, transform: [{ scale }] }]}>
        <Text style={styles.splashTitle}>
          <Text style={{ color: '#FFFFFF' }}>CHEAT </Text>
          <Text style={{ color: theme.accent }}>AI</Text>
        </Text>
      </Animated.View>
    </Animated.View>
  );
};

const AnimatedBubble = ({ item, theme, ui, onZoomPhoto, onZoomSvg }) => {
  const translateY = useRef(new Animated.Value(16)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const isUser = item.role === 'user';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, friction: 8, tension: 85, useNativeDriver: true })
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[
        styles.msgRow,
        isUser ? styles.msgRowRight : styles.msgRowLeft,
        { opacity, transform: [{ translateY }] }
      ]}
    >
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: theme.accent, borderColor: theme.accent, borderBottomRightRadius: 4 }
            : { backgroundColor: '#0B0F17', borderColor: theme.border, borderBottomLeftRadius: 4 }
        ]}
      >
        {item.imageUri && (
          <TouchableOpacity activeOpacity={0.85} onPress={() => onZoomPhoto(item.imageUri)}>
            <Image source={{ uri: item.imageUri }} style={styles.msgImage} resizeMode="cover" />
            <Text style={[styles.zoomHint, { color: isUser ? theme.onAccent : theme.sub }]}>{ui.photoHint}</Text>
          </TouchableOpacity>
        )}

        {item.text ? (
          <Text
            selectable
            style={[
              styles.msgText,
              { color: isUser ? theme.onAccent : '#F8FAFC', fontWeight: isUser ? '700' : '500' }
            ]}
          >
            {item.text}
          </Text>
        ) : null}

        {!isUser && item.svg && (
          <View style={[styles.chartBox, !item.text && { marginTop: 0, paddingTop: 0, borderTopWidth: 0 }]}>
            <Text style={[styles.chartHint, { color: theme.accent }]}>{ui.chartHint}</Text>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => onZoomSvg(item.svg)}
              style={[styles.chartFrame, { borderColor: theme.accent }]}
            >
              <SvgXml xml={item.svg} width="100%" height="100%" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Animated.View>
  );
};

export default function App() {
  const [splashVisible, setSplashVisible] = useState(true);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [panicActive, setPanicActive] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  const [camBusy, setCamBusy] = useState(false);
  const [camPermission, requestCamPermission] = useCameraPermissions();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState(THEMES[0]);
  const [lang, setLang] = useState(LANGUAGES[0]);

  const [zoomImageUri, setZoomImageUri] = useState(null);
  const [zoomSvgCode, setZoomSvgCode] = useState(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [saveToast, setSaveToast] = useState('');

  const flatListRef = useRef(null);
  const cameraRef = useRef(null);
  const svgSnapRef = useRef(null);

  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  const ui = lang.ui;

  useEffect(() => {
    (async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(STORAGE_THEME_KEY);
        if (savedTheme) {
          const found = THEMES.find((t) => t.id === savedTheme);
          if (found) setTheme(found);
        }
        const savedLang = await AsyncStorage.getItem(STORAGE_LANG_KEY);
        if (savedLang) {
          const foundL = LANGUAGES.find((l) => l.code === savedLang);
          if (foundL) setLang(foundL);
        }
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, (e) => {
      setKeyboardHeight(e?.endCoordinates?.height || 0);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 60);
    });
    const s2 = Keyboard.addListener(hideEv, () => setKeyboardHeight(0));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  useEffect(() => {
    if (!loading) return;
    const anim = (v, delay) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.25, duration: 220, useNativeDriver: true })
      ]);
    const loop = Animated.loop(Animated.parallel([anim(dot1, 0), anim(dot2, 110), anim(dot3, 220)]));
    loop.start();
    return () => loop.stop();
  }, [loading]);

  const callGeminiFast = async (historyMessages, allowChart) => {
    const contents = historyMessages.map((m) => {
      const parts = [];
      const txt = m.role === 'user' ? m.prompt : m.rawReply;
      if (txt) parts.push({ text: txt });
      if (m.role === 'user' && m.imageBase64) {
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: m.imageBase64 } });
      }
      return { role: m.role === 'user' ? 'user' : 'model', parts };
    });

    const payload = {
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(lang, allowChart) }]
      },
      contents,
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1200
      }
    };

    for (const modelId of MODEL_CANDIDATES) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const candidateText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
        if (candidateText) return candidateText;
      } catch (_) {}
    }
    throw new Error('AI_FAILED');
  };

  const sendMessage = async (overrideText, imageData) => {
    const cleanInput = (overrideText !== undefined ? overrideText : inputText).trim();
    if ((!cleanInput && !imageData) || loading) return;

    const hasImage = Boolean(imageData);
    const allowChart = hasImage || CHART_KEYWORDS.test(cleanInput);
    const promptForModel = cleanInput || AUTO_PHOTO_PROMPT;

    const userMsg = {
      id: String(Date.now()),
      role: 'user',
      text: cleanInput || ui.photoLabel,
      prompt: promptForModel,
      imageUri: imageData ? imageData.uri : null,
      imageBase64: imageData ? imageData.base64 : null
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setLoading(true);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const rawReply = await callGeminiFast(nextHistory, allowChart);
      const parsed = parseReplyAndSvg(rawReply);
      const aiMsg = {
        id: String(Date.now() + 1),
        role: 'ai',
        text: parsed.text,
        rawReply,
        svg: parsed.svg
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (_) {
      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: 'ai', text: ui.errorText, rawReply: '', svg: null }
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const handleOpenCam = async () => {
    if (loading) return;
    Keyboard.dismiss();
    if (!camPermission || !camPermission.granted) {
      const perm = await requestCamPermission();
      if (!perm.granted) return;
    }
    setCamBusy(false);
    setCamOpen(true);
  };

  const handleSnapPhoto = async () => {
    if (!cameraRef.current || camBusy) return;
    setCamBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.45,
        base64: true,
        skipProcessing: true
      });
      setCamOpen(false);
      setCamBusy(false);
      if (photo?.base64) {
        await sendMessage(inputText, { uri: photo.uri, base64: photo.base64 });
      }
    } catch (_) {
      setCamOpen(false);
      setCamBusy(false);
    }
  };

  const handlePickGallery = async () => {
    if (loading) return;
    Keyboard.dismiss();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.5,
      base64: true
    });

    if (!result.canceled && result.assets?.[0]?.base64) {
      await sendMessage(inputText, {
        uri: result.assets[0].uri,
        base64: result.assets[0].base64
      });
    }
  };

  const handleSaveZoomed = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        setSaveToast(ui.savedErr);
        return;
      }
      if (zoomImageUri) {
        await MediaLibrary.saveToLibraryAsync(zoomImageUri);
        setSaveToast(ui.savedOk);
      } else if (zoomSvgCode && svgSnapRef.current) {
        const uri = await captureRef(svgSnapRef, { format: 'png', quality: 1 });
        await MediaLibrary.saveToLibraryAsync(uri);
        setSaveToast(ui.savedOk);
      }
    } catch (_) {
      setSaveToast(ui.savedErr);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar hidden={panicActive || splashVisible} barStyle="light-content" backgroundColor="#000000" />

      {/* PANIC: 100% czarny ekran, kliknięcie przywraca */}
      <Modal visible={panicActive} transparent={false} animationType="none" statusBarTranslucent>
        <Pressable style={styles.panicScreen} onPress={() => setPanicActive(false)} />
      </Modal>

      {/* Szybki aparat CAM */}
      <Modal visible={camOpen && !panicActive} animationType="fade" statusBarTranslucent onRequestClose={() => setCamOpen(false)}>
        <View style={styles.camWrap}>
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
          <SafeAreaView style={styles.camOverlay}>
            <View style={styles.camTop}>
              <TouchableOpacity onPress={() => setCamOpen(false)} style={[styles.camCloseBtn, { borderColor: theme.accent }]}>
                <Text style={[styles.camCloseTxt, { color: theme.accent }]}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setCamOpen(false);
                  setPanicActive(true);
                }}
                style={[styles.panicBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.panicTxt, { color: theme.onAccent }]}>PANIC</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.camBottom}>
              <Text style={[styles.camHintTxt, { color: theme.accent }]}>{camBusy ? ui.camSending : ui.camHint}</Text>
              <TouchableOpacity
                disabled={camBusy}
                onPress={handleSnapPhoto}
                style={[styles.shutterRing, { borderColor: theme.accent }]}
              >
                <View style={[styles.shutterCore, { backgroundColor: theme.accent }]} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Powiększenie wykresu / zdjęcia */}
      <Modal
        visible={Boolean(zoomImageUri || zoomSvgCode)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setZoomImageUri(null);
          setZoomSvgCode(null);
          setZoomScale(1);
          setSaveToast('');
        }}
      >
        <View style={styles.zoomBg}>
          <View style={styles.zoomBar}>
            <View style={styles.zoomBtns}>
              <TouchableOpacity onPress={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))} style={[styles.zoomBtn, { borderColor: theme.accent }]}>
                <Text style={{ color: theme.accent, fontWeight: '900' }}>-</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setZoomScale(1)} style={[styles.zoomBtn, { borderColor: theme.accent }]}>
                <Text style={{ color: theme.accent, fontWeight: '900' }}>{Math.round(zoomScale * 100)}%</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))} style={[styles.zoomBtn, { borderColor: theme.accent }]}>
                <Text style={{ color: theme.accent, fontWeight: '900' }}>+</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={() => {
                setZoomImageUri(null);
                setZoomSvgCode(null);
                setZoomScale(1);
                setSaveToast('');
              }}
              style={[styles.zoomBtn, { borderColor: theme.accent }]}
            >
              <Text style={{ color: theme.accent, fontWeight: '900' }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.zoomCenter}>
            {zoomImageUri && (
              <Image
                source={{ uri: zoomImageUri }}
                style={{ width: SCREEN_WIDTH - 24, height: SCREEN_HEIGHT * 0.62, transform: [{ scale: zoomScale }] }}
                resizeMode="contain"
              />
            )}
            {zoomSvgCode && (
              <View
                ref={svgSnapRef}
                collapsable={false}
                style={[styles.zoomSvgCard, { borderColor: theme.accent, transform: [{ scale: zoomScale }] }]}
              >
                <SvgXml xml={zoomSvgCode} width="100%" height="100%" />
              </View>
            )}
          </ScrollView>

          <View style={styles.zoomFooter}>
            {saveToast ? <Text style={[styles.toastTxt, { color: theme.accent }]}>{saveToast}</Text> : null}
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.accent }]} onPress={handleSaveZoomed}>
              <Text style={[styles.saveBtnTxt, { color: theme.onAccent }]}>{ui.saveBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Ustawienia u góry po prawej */}
      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSettingsOpen(false)} />
          <View style={[styles.settingsCard, { borderColor: theme.accent }]}>
            <View style={styles.settingsTop}>
              <Text style={[styles.settingsTitle, { color: theme.accent }]}>{ui.settingsTitle}</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)} style={[styles.closeBtn, { borderColor: theme.accent }]}>
                <Text style={{ color: theme.accent, fontWeight: '900' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionLabel, { color: theme.sub }]}>{ui.themeSection}</Text>
            <View style={styles.optionGroup}>
              {THEMES.map((item) => {
                const active = item.id === theme.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.optionRow,
                      { borderColor: active ? item.accent : '#1E293B' },
                      active && { backgroundColor: item.accent }
                    ]}
                    onPress={async () => {
                      setTheme(item);
                      try { await AsyncStorage.setItem(STORAGE_THEME_KEY, item.id); } catch (_) {}
                    }}
                  >
                    <View style={[styles.colorSwatch, { backgroundColor: item.accent, borderColor: active ? item.onAccent : item.accent }]} />
                    <Text style={[styles.optionTxt, { color: active ? item.onAccent : '#FFFFFF' }]}>{item.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { color: theme.sub, marginTop: 14 }]}>{ui.langSection}</Text>
            <View style={styles.optionGroup}>
              {LANGUAGES.map((l) => {
                const active = l.code === lang.code;
                return (
                  <TouchableOpacity
                    key={l.code}
                    style={[
                      styles.optionRow,
                      { borderColor: active ? theme.accent : '#1E293B' },
                      active && { backgroundColor: theme.accent }
                    ]}
                    onPress={async () => {
                      setLang(l);
                      try { await AsyncStorage.setItem(STORAGE_LANG_KEY, l.code); } catch (_) {}
                    }}
                  >
                    <Text style={[styles.optionTxt, { color: active ? theme.onAccent : '#FFFFFF' }]}>{l.name} ({l.code})</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Górny pasek: logo, PANIC, Ustawienia */}
      <View style={styles.topHeader}>
        <View style={styles.brandBox}>
          <Text style={styles.brandWhite}>CHEAT </Text>
          <Text style={[styles.brandAccent, { color: theme.accent }]}>AI</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          style={[styles.panicBtn, { backgroundColor: theme.accent }]}
          onPress={() => {
            Keyboard.dismiss();
            setSettingsOpen(false);
            setCamOpen(false);
            setPanicActive(true);
          }}
        >
          <Text style={[styles.panicTxt, { color: theme.onAccent }]}>PANIC</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.gearBtn, { borderColor: theme.accent }]}
          onPress={() => {
            Keyboard.dismiss();
            setSettingsOpen(true);
          }}
        >
          <Text style={[styles.gearTxt, { color: theme.accent }]}>⚙</Text>
        </TouchableOpacity>
      </View>

      {/* Czat + pasek wpisywania unoszący się nad klawiaturą */}
      <View style={[styles.mainBody, { paddingBottom: keyboardHeight }]}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.chatContainer}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <AnimatedBubble
              item={item}
              theme={theme}
              ui={ui}
              onZoomPhoto={(uri) => {
                setZoomScale(1);
                setSaveToast('');
                setZoomImageUri(uri);
              }}
              onZoomSvg={(svg) => {
                setZoomScale(1);
                setSaveToast('');
                setZoomSvgCode(svg);
              }}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyLogo}>
                <Text style={{ color: '#FFFFFF' }}>CHEAT </Text>
                <Text style={{ color: theme.accent }}>AI</Text>
              </Text>
              <Text style={[styles.emptySub, { color: theme.sub }]}>{ui.emptySub}</Text>
            </View>
          }
          ListFooterComponent={
            loading ? (
              <View style={styles.loaderRow}>
                <Animated.View style={[styles.dot, { opacity: dot1, backgroundColor: theme.accent }]} />
                <Animated.View style={[styles.dot, { opacity: dot2, backgroundColor: theme.accent }]} />
                <Animated.View style={[styles.dot, { opacity: dot3, backgroundColor: theme.accent }]} />
                <Text style={[styles.loaderTxt, { color: theme.accent }]}>{ui.analyzing}</Text>
              </View>
            ) : null
          }
        />

        {/* Dolny pasek: CAM i IMG po lewej + pole tekstowe (Enter wysyła) */}
        <View style={[styles.bottomBar, { borderTopColor: '#1E293B' }]}>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={loading}
            onPress={handleOpenCam}
            style={[styles.mediaBtn, { borderColor: theme.accent }]}
          >
            <Text style={[styles.mediaBtnTxt, { color: theme.accent }]}>CAM</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={loading}
            onPress={handlePickGallery}
            style={[styles.mediaBtn, { borderColor: theme.accent }]}
          >
            <Text style={[styles.mediaBtnTxt, { color: theme.accent }]}>IMG</Text>
          </TouchableOpacity>

          <TextInput
            style={[styles.inputField, { borderColor: theme.accent, color: '#FFFFFF' }]}
            value={inputText}
            onChangeText={setInputText}
            placeholder={ui.placeholder}
            placeholderTextColor="#64748B"
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={() => sendMessage(inputText, null)}
          />

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={loading}
            onPress={() => sendMessage(inputText, null)}
            style={[styles.sendBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.sendBtnTxt, { color: theme.onAccent }]}>↑</Text>
          </TouchableOpacity>
        </View>
      </View>

      {splashVisible && <IntroSplash theme={theme} onDone={() => setSplashVisible(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  mainBody: { flex: 1 },
  panicScreen: { flex: 1, backgroundColor: '#000000' },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999
  },
  splashBadge: {
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 2,
    backgroundColor: '#070A10'
  },
  splashTitle: { fontSize: 28, fontWeight: '900', letterSpacing: 3 },
  topHeader: {
    height: 64,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#000000'
  },
  brandBox: { flexDirection: 'row', alignItems: 'center' },
  brandWhite: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 1 },
  brandAccent: { fontSize: 15, fontWeight: '900', letterSpacing: 1 },
  panicBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  panicTxt: { fontSize: 15, fontWeight: '900', letterSpacing: 3.5 },
  gearBtn: {
    width: 46,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: '#0B0F17',
    justifyContent: 'center',
    alignItems: 'center'
  },
  gearTxt: { fontSize: 20 },
  chatContainer: { padding: 14, paddingBottom: 20, flexGrow: 1 },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 110, paddingHorizontal: 20 },
  emptyLogo: { fontSize: 32, fontWeight: '900', letterSpacing: 2, marginBottom: 10 },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  msgRow: { marginBottom: 12, flexDirection: 'row' },
  msgRowRight: { justifyContent: 'flex-end' },
  msgRowLeft: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '92%', padding: 13, borderRadius: 14, borderWidth: 1.2 },
  msgImage: { width: 220, height: 155, borderRadius: 8, marginBottom: 4 },
  zoomHint: { fontSize: 10, fontWeight: '700', marginBottom: 6 },
  msgText: { fontSize: 14.5, lineHeight: 21 },
  chartBox: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#1E293B' },
  chartHint: { fontSize: 10, fontWeight: '900', letterSpacing: 0.7, marginBottom: 8 },
  chartFrame: {
    width: 290,
    height: 245,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden'
  },
  loaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingLeft: 4 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  loaderTxt: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2, marginLeft: 4 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    backgroundColor: '#000000',
    gap: 7
  },
  mediaBtn: {
    height: 44,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: '#0B0F17',
    justifyContent: 'center',
    alignItems: 'center'
  },
  mediaBtnTxt: { fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  inputField: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    backgroundColor: '#0B0F17',
    fontSize: 14
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  sendBtnTxt: { fontSize: 20, fontWeight: '900' },
  camWrap: { flex: 1, backgroundColor: '#000000' },
  camOverlay: { flex: 1, justifyContent: 'space-between' },
  camTop: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  camCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  camCloseTxt: { fontSize: 16, fontWeight: '900' },
  camBottom: {
    alignItems: 'center',
    paddingBottom: 30,
    paddingTop: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
    gap: 12
  },
  camHintTxt: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  shutterRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3.5,
    justifyContent: 'center',
    alignItems: 'center'
  },
  shutterCore: { width: 60, height: 60, borderRadius: 30 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  settingsCard: {
    width: '100%',
    maxWidth: 370,
    backgroundColor: '#090D16',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 18
  },
  settingsTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14
  },
  settingsTitle: { fontSize: 15, fontWeight: '900', letterSpacing: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  sectionLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase' },
  optionGroup: { gap: 8 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: '#000000',
    gap: 10
  },
  colorSwatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  optionTxt: { fontSize: 13.5, fontWeight: '800' },
  zoomBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.96)' },
  zoomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 46,
    paddingBottom: 12
  },
  zoomBtns: { flexDirection: 'row', gap: 8 },
  zoomBtn: {
    paddingHorizontal: 13,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: '#0B0F17',
    justifyContent: 'center',
    alignItems: 'center'
  },
  zoomCenter: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  zoomSvgCard: {
    width: 340,
    height: 285,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden'
  },
  zoomFooter: { padding: 14, gap: 8 },
  toastTxt: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  saveBtn: { height: 46, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  saveBtnTxt: { fontSize: 13, fontWeight: '900', letterSpacing: 1.5 }
});