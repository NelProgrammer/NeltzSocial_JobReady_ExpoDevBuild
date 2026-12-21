import React, { useContext, useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Image, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, Alert, BackHandler } from 'react-native';
import { Text, Button, Surface, TextInput, useTheme, Divider, IconButton, Avatar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthContext } from '../context/AuthContext';
import { passwordPlaceholderForProfile, profileTypeIcon, profileConnectivityLabel, careerIdentity, identityValuesFromCareer, dobPasswordYyyymmdd, isServerProfile } from '@jobready/core';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useNetInfo } from '@react-native-community/netinfo';
import { ResumeContext } from '../context/ResumeContext';
import { coreStore } from '../store/coreClient';

type Profile = {
  id: string;
  name: string;
  isGuest?: boolean;
  isLocal?: boolean;
  isOnline?: boolean;
  accessToken?: string;
  password?: string;
  socialLinks?: { google?: boolean };
  lastLogin?: number;
};

type LoginScreenProps = {};

const LoginScreen: React.FC<LoginScreenProps> = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const openCareerData = Boolean(route.params?.openCareerData);
  const reactivateProfileId = route.params?.reactivateProfileId || null;
  const socialLink = Boolean(route.params?.socialLink);
  const netInfo = useNetInfo();
  const isConnected = netInfo.isConnected ?? true;
  const { user, profiles, listedProfiles, login, createProfile, createGuestProfile, deleteProfile, backendUrl, identityAuthFields, renameProfile } = useContext(AuthContext) as any;
  const resumeCtx = useContext(ResumeContext) as any;
  const recentProfiles = listedProfiles || profiles;
  const [onlineStep, setOnlineStep] = useState<'none' | 'choice' | 'online' | 'social'>('none');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [newName, setNewName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [localPassword, setLocalPassword] = useState<string>('');
  const [pendingProfileId, setPendingProfileId] = useState<string | null>(null);
  const [profilePassword, setProfilePassword] = useState<string>('');
  const [guestDob, setGuestDob] = useState('');
  const [guestDobGate, setGuestDobGate] = useState(false);
  const guestCareerRef = useRef<any>(null);
  const lastBackPress = useRef<number>(0);

  const finishCareerOpen = () => {
    if (openCareerData) navigation.navigate('Editor');
    else if (navigation.canGoBack?.()) navigation.goBack();
    else navigation.navigate('Hub');
  };

  useEffect(() => {
    if (socialLink) {
      setOnlineStep('social');
      return;
    }
    if (reactivateProfileId) {
      setPendingProfileId(reactivateProfileId);
      return;
    }
    if (user && !openCareerData) {
      if (navigation.canGoBack?.()) {
        navigation.goBack();
      } else {
        navigation.navigate('Hub' as never);
      }
    }
  }, [user, navigation, openCareerData, reactivateProfileId, socialLink]);

  useEffect(() => {
    const backAction = () => {
      const now = Date.now();
      if (now - lastBackPress.current < 2000) {
        Alert.alert('Exit App', 'Are you sure you want to close JobReady?', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Exit', style: 'destructive', onPress: () => BackHandler.exitApp() },
        ]);
      } else {
        lastBackPress.current = now;
      }
      return true;
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => subscription.remove();
  }, []);

  const showExitConfirmation = () => {
    Alert.alert('Exit App', 'Are you sure you want to close JobReady?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Exit', style: 'destructive', onPress: () => BackHandler.exitApp() },
    ]);
  };

  const careerLooksFilled = (career: any) => {
    const names = identityValuesFromCareer(career);
    const identity = careerIdentity(career);
    return Boolean((names.firstName || names.surname) && (identity.idNumber || identity.dateOfBirth));
  };

  const openGuestForCareer = async () => {
    const guest = await createGuestProfile();
    if (openCareerData && guest?.isGuest) {
      await coreStore.whenReady();
      const doc = await coreStore.loadProfileDocument(guest.id);
      const career = doc?.career_data;
      guestCareerRef.current = career;
      if (careerLooksFilled(career)) {
        setGuestDob('');
        setGuestDobGate(true);
        return;
      }
    }
    finishCareerOpen();
  };

  const confirmGuestDob = async () => {
    const career = guestCareerRef.current || resumeCtx?.resumeData;
    const expected = dobPasswordYyyymmdd(careerIdentity(career));
    const typedDob = dobPasswordYyyymmdd({ dateOfBirth: guestDob });
    if (!typedDob || (expected && typedDob !== expected)) {
      Alert.alert('Date of birth', 'The date of birth did not match.', [
        { text: 'Confirm', onPress: () => undefined },
        { text: 'Go to Hub', onPress: () => navigation.navigate('Hub') },
        { text: 'Force new profiles', onPress: () => { void forceNewGuest(); } },
      ]);
      return;
    }
    const names = identityValuesFromCareer(career);
    const loginName = [names.firstName, names.middleName, names.surname].filter(Boolean).join('_') || 'Local';
    await renameProfile(user.id, loginName, typedDob);
    setGuestDobGate(false);
    finishCareerOpen();
  };

  const forceNewGuest = async () => {
    if (user?.id) await deleteProfile(user.id);
    await createGuestProfile();
    setGuestDobGate(false);
    finishCareerOpen();
  };

  const handleCreateProfile = async () => {
    const name = newName.trim();
    if (name) {
      try {
        const identity = identityAuthFields ? await identityAuthFields() : {};
        const checkRes = await fetch(`${backendUrl || 'http://localhost:8000'}/auth/identity-check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(identity),
        });
        if (checkRes.ok) {
          const check = await checkRes.json();
          if (check?.match) {
            Alert.alert(
              'Existing profile',
              'An Online or Social profile already matches. Sign in to that profile, or create a new local profile anyway.',
              [
                { text: 'Sign in', style: 'cancel', onPress: () => setOnlineStep('choice') },
                { text: 'Create anyway', onPress: () => { void createLocalWithPassword(name); } },
              ],
            );
            return;
          }
        }
      } catch {
        /* offline create stays local */
      }
      await createLocalWithPassword(name);
    }
  };

  const createLocalWithPassword = async (name: string) => {
    const passwordValue = localPassword;
    if (!passwordValue) {
      Alert.alert('Create', 'Enter a password.');
      return;
    }
    await createProfile(name, { local: true }, { password: passwordValue });
    setNewName('');
    setLocalPassword('');
  };

  return (
    <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 8, paddingBottom: Math.max(insets.bottom, 20) }]}>
          {/* Exit App Button — Top Left */}
          <TouchableOpacity style={styles.exitBtnTopLeft} onPress={showExitConfirmation}>
            <MaterialCommunityIcons name="power" size={16} color="#fff" />
            <Text style={styles.exitBtnTopLeftText}>Exit App</Text>
          </TouchableOpacity>

          <View style={styles.logoContainer}>
            <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
            <Text variant="headlineMedium" style={styles.title}>JobReady</Text>
            <Text variant="bodyLarge" style={styles.subtitle}>By NeltzSocial</Text>
          </View>

          <Surface style={styles.surface} elevation={0}>
            <Text variant="titleLarge" style={styles.surfaceTitle}>Welcome</Text>

            {onlineStep === 'none' ? (
            <>
            <View style={styles.dividerContainer}>
              <Divider style={styles.divider} />
              <Text style={styles.dividerText}>RECENT PROFILES</Text>
              <Divider style={styles.divider} />
            </View>

            {/* 2. PROFILE LIST */}
            <View style={styles.profileList}>
              {[...(recentProfiles || [])].length === 0 ? (
                <Text style={styles.footerNote}>Nothing to add to the Recent Profile list.</Text>
              ) : null}
              {[...(recentProfiles || [])].sort((a, b) => (b.lastLogin || 0) - (a.lastLogin || 0)).map((p: Profile) => (
                <View key={p.id} style={styles.profileItem}>
                  <TouchableOpacity style={styles.profileInfo} onPress={() => {
                    if (p.password || (isServerProfile(p) && !p.accessToken)) {
                      setPendingProfileId(p.id);
                      setProfilePassword('');
                      return;
                    }
                    login(p.id).then(() => finishCareerOpen());
                  }}>
                    <Avatar.Icon size={32} icon="account" style={{ backgroundColor: "#6366f1" }} />
                    <View style={{ marginLeft: 12 }}>
                      <Text style={styles.profileName}>{p.name}</Text>
                      <Text style={styles.profileSub}>{profileTypeIcon(p).toUpperCase()}{profileConnectivityLabel(p, isConnected) ? ` · ${profileConnectivityLabel(p, isConnected)}` : ''}</Text>
                    </View>
                  </TouchableOpacity>
                  <IconButton icon="trash-can-outline" iconColor="rgba(255,0,0,0.4)" size={20} onPress={() => deleteProfile(p.id)} />
                </View>
              ))}
            </View>

            <Text style={styles.footerNote}>
              A Guest profile has no password until it is renamed or upgraded. Then the password is the date of birth.
            </Text>
            {pendingProfileId ? (
              <View style={styles.createContainer}>
                <TextInput
                  placeholder={passwordPlaceholderForProfile((profiles || []).find((p: any) => p.id === pendingProfileId))}
                  value={profilePassword}
                  onChangeText={setProfilePassword}
                  mode="outlined"
                  secureTextEntry
                  style={styles.input}
                  textColor="#fff"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  dense
                />
                <Button
                  mode="contained"
                  buttonColor="#6366f1"
                  onPress={async () => {
                    try {
                      await login(pendingProfileId, profilePassword);
                      setPendingProfileId(null);
                      finishCareerOpen();
                    } catch (err: any) {
                      Alert.alert('Sign in', err?.message || 'Password does not match. Use the date of birth as YYYYMMDD.');
                    }
                  }}
                >
                  Sign in
                </Button>
              </View>
            ) : null}

            <Button mode="contained" onPress={() => { void openGuestForCareer(); }} style={{ marginTop: 16 }} buttonColor="#6366f1">
              Go to Guest Profile
            </Button>
            <Button mode="outlined" onPress={() => setOnlineStep('choice')} style={{ marginTop: 12 }} textColor="#fff">
              Sign in to an existing Online account
            </Button>
            <Button mode="text" textColor="#fff" onPress={() => navigation.navigate('Hub')} style={{ marginTop: 12 }}>
              Back to Hub
            </Button>
            {guestDobGate ? (
              <View style={styles.createContainer}>
                <TextInput
                  placeholder="Enter Date of Birth (YYYYMMDD, e.g. 19940101)"
                  value={guestDob}
                  onChangeText={setGuestDob}
                  mode="outlined"
                  keyboardType="number-pad"
                  style={styles.input}
                  textColor="#fff"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  dense
                />
                <Button mode="contained" buttonColor="#6366f1" onPress={() => { void confirmGuestDob(); }}>Confirm</Button>
                <Button mode="text" textColor="#fff" onPress={() => navigation.navigate('Hub')}>Go to Hub</Button>
                <Button mode="text" textColor="#fff" onPress={() => { void forceNewGuest(); }}>Force new profiles</Button>
              </View>
            ) : null}
            </>
            ) : null}

            {onlineStep === 'choice' ? (
              <View style={styles.createContainer}>
                <Text style={styles.surfaceTitle}>Sign in to an existing Online account</Text>
                <Button mode="contained" buttonColor="#6366f1" onPress={() => setOnlineStep('online')}>Online</Button>
                <Button mode="contained" buttonColor="#6366f1" onPress={() => setOnlineStep('social')}>Social</Button>
                <Button mode="text" textColor="#fff" onPress={() => setOnlineStep('none')}>Back</Button>
              </View>
            ) : null}

            {onlineStep === 'online' ? (
              <View style={styles.createContainer}>
                <TextInput
                  placeholder="Email..."
                  value={email}
                  onChangeText={setEmail}
                  mode="outlined"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={styles.input}
                  textColor="#fff"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  dense
                />
                <TextInput
                  placeholder="Password"
                  value={password}
                  onChangeText={setPassword}
                  mode="outlined"
                  secureTextEntry
                  style={styles.input}
                  textColor="#fff"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  dense
                />
                <View style={styles.buttonRow}>
                  <Button
                    mode="contained"
                    buttonColor="#6366f1"
                    style={styles.rowButton}
                    onPress={() => {
                      const mail = email.trim();
                      const pass = password.trim();
                      if (!mail || !pass) {
                        Alert.alert('Sign in', 'Enter the email and password for the Online account.');
                        return;
                      }
                      createProfile(mail, {}, { email: mail, password: pass, name: mail.split('@')[0], login: true });
                    }}
                  >
                    Sign in
                  </Button>
                  <Button
                    mode="contained"
                    buttonColor="#6366f1"
                    style={styles.rowButton}
                    onPress={() => {
                      const mail = email.trim();
                      const pass = password.trim();
                      if (!mail || !pass) {
                        Alert.alert('Sign Up', 'Enter the email and password to create the Online account.');
                        return;
                      }
                      createProfile(mail, {}, { email: mail, password: pass, name: mail.split('@')[0], signup: true });
                    }}
                  >
                    Sign Up
                  </Button>
                </View>
                <Button mode="text" textColor="#fff" onPress={() => setOnlineStep('choice')}>Back</Button>
              </View>
            ) : null}

            {onlineStep === 'social' ? (
              <View>
                <View style={styles.socialGrid}>
                  <Button mode="contained" icon="google" onPress={() => Alert.alert('Sign in', 'Social sign-in will use the same backend session as web (Mod_4). Not wired on device yet.')} style={[styles.socialBtn, { backgroundColor: '#4285F4' }]} labelStyle={{ color: '#fff' }}>
                    Google
                  </Button>
                  <Button mode="contained" icon="linkedin" onPress={() => Alert.alert('Sign in', 'Social sign-in will use the same backend session as web (Mod_4). Not wired on device yet.')} style={[styles.socialBtn, { backgroundColor: '#0077B5' }]} labelStyle={{ color: '#fff' }}>
                    LinkedIn
                  </Button>
                </View>
                <View style={[styles.socialGrid, { marginTop: 12 }]}>
                  <Button mode="contained" icon="facebook" onPress={() => Alert.alert('Sign in', 'Social sign-in will use the same backend session as web (Mod_4). Not wired on device yet.')} style={[styles.socialBtn, { backgroundColor: '#1877F2' }]} labelStyle={{ color: '#fff' }}>
                    Facebook
                  </Button>
                  <Button mode="contained" icon="twitter" onPress={() => Alert.alert('Sign in', 'Social sign-in will use the same backend session as web (Mod_4). Not wired on device yet.')} style={[styles.socialBtn, { backgroundColor: '#000' }]} labelStyle={{ color: '#fff' }}>
                    Twitter
                  </Button>
                </View>
                <Button mode="text" textColor="#fff" onPress={() => setOnlineStep('choice')}>Back</Button>
              </View>
            ) : null}
          </Surface>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  exitBtnTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  exitBtnTopLeftText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  logoContainer: { alignItems: 'center', marginBottom: 32 },
  logo: { width: 80, height: 80 },
  title: { color: '#fff', fontWeight: 'bold', marginTop: 12 },
  subtitle: { color: 'rgba(255, 255, 255, 0.6)' },
  surface: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  surfaceTitle: { textAlign: 'center', marginBottom: 24, fontWeight: 'bold', color: '#fff' },
  socialGrid: { flexDirection: 'row', gap: 8 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowButton: { flexGrow: 1, flexBasis: 140, borderRadius: 12 },
  socialBtn: { flex: 1, borderRadius: 12 },
  dividerContainer: { flexDirection: 'row', alignItems: 'center', marginVertical: 24 },
  divider: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  dividerText: { marginHorizontal: 12, color: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 'bold' },
  profileList: { gap: 12 },
  profileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 4,
    paddingLeft: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  profileInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  profileName: { color: '#fff', fontWeight: 'bold' },
  profileSub: { color: 'rgba(255,255,255,0.4)', fontSize: 10 },
  createContainer: { flexDirection: 'column', gap: 8 },
  input: { flex: 1, backgroundColor: 'transparent' },
  createBtn: { justifyContent: 'center', borderRadius: 12 },
  footerNote: { textAlign: 'center', fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: 16 },
});

export default LoginScreen;
