import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, BackHandler, Button, Linking, StatusBar, StyleSheet, Text, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import * as ImagePicker from 'expo-image-picker';
import {portalOrigin, portalURL, installCameraButtons} from './portal';

import storeLinks from './store-links.json';

export default function App() {
  const web = useRef(null);
  const canGoBack = useRef(false);
  const capturing = useRef(false);
  const [failed, setFailed] = useState(false);
  const [session, setSession] = useState(0);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current || !web.current) return false;
      web.current.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  async function onMessage({nativeEvent}) {
    let msg;
    try {
      if (new URL(nativeEvent.url).origin !== portalOrigin) return;
      msg = JSON.parse(nativeEvent.data);
    } catch { return; }
    if (msg.type === 'lost') {
      Alert.alert('Trip form changed', 'Open the correct trip and attach the photo again.');
      return;
    }
    if (msg.type !== 'camera' || capturing.current || !/^\d+-\d+$/.test(msg.token)) return;
    capturing.current = true;
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access', 'Allow camera access in Settings, or choose an existing photo in the trip form.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        cameraType: ImagePicker.CameraType.back, mediaTypes: ['images'], quality: 0.65, base64: true
      });
      if (result.canceled) return;
      const data = result.assets[0].base64;
      if (!data || data.length > 16 * 1024 * 1024) {
        Alert.alert('Photo too large', 'Choose a smaller photo in the upload field.');
        return;
      }
      web.current?.injectJavaScript(`
        if (location.origin === ${JSON.stringify(portalOrigin)}) {
          if (!window.attachOdometerPhoto?.(${JSON.stringify(msg.token)}, ${JSON.stringify(data)})) {
            window.ReactNativeWebView.postMessage(JSON.stringify({type:'lost'}));
          }
        } true;`);
    } catch {
      Alert.alert('Camera unavailable', 'Choose an existing photo or try the camera again.');
    } finally { capturing.current = false; }
  }

  function navigate(request) {
    if (request.url === 'about:blank') return true;
    let url;
    try { url = new URL(request.url); } catch { return false; }
    if (url.protocol !== 'https:') return false;
    if (url.origin === portalOrigin || url.hostname === 'share.streamlit.io' ||
        url.hostname === 'share.streamlit.app') return true;
    if (request.isTopFrame !== false && request.navigationType === 'click') {
      Linking.openURL(request.url).catch(() => Alert.alert('Unable to open this link.'));
    }
    return false;
  }

  return <SafeAreaProvider><SafeAreaView style={styles.root}>
    <StatusBar barStyle="dark-content" />
    {failed ? <View style={styles.center}>
      <Text style={styles.title}>Gate Pass is unavailable</Text>
      <Text style={styles.detail}>Check your internet connection and try again.</Text>
      <Button title="Try again" onPress={() => {canGoBack.current = false; setSession(session + 1); setFailed(false);}} />
    </View> : <WebView key={session} ref={web} source={{uri:portalURL}}
      style={styles.root} javaScriptEnabled domStorageEnabled allowsInlineMediaPlayback
      mixedContentMode="never" allowFileAccess={false} allowsBackForwardNavigationGestures
      onShouldStartLoadWithRequest={navigate} originWhitelist={['*']}
      onNavigationStateChange={state => {canGoBack.current = state.canGoBack;}}
      injectedJavaScript={installCameraButtons} onMessage={onMessage}
      startInLoadingState renderLoading={() => <View style={styles.loading}><ActivityIndicator /></View>}
      onError={() => setFailed(true)} onContentProcessDidTerminate={() => setFailed(true)}
      onRenderProcessGone={() => setFailed(true)} />}
    {storeLinks.privacyPolicyUrl ? <Text accessibilityRole="link"
      style={{color:'#145065',padding:10,textAlign:'center'}}
      onPress={() => Linking.openURL(storeLinks.privacyPolicyUrl).catch(() => Alert.alert('Unable to open privacy policy.'))}>
      Privacy policy
    </Text> : null}
  </SafeAreaView></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:'white'}, center:{flex:1,justifyContent:'center',alignItems:'center',padding:24},
  title:{fontSize:21,fontWeight:'600'}, detail:{marginVertical:16,textAlign:'center'},
  loading:{...StyleSheet.absoluteFillObject,justifyContent:'center',backgroundColor:'white'}
});
