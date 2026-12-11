export const portalURL = 'https://vehicle-gate-pass-app-hehuhb5pfuc5smsejqotpf.streamlit.app/?embed=true#submit-a-new-vehicle-request';export const portalOrigin = new URL(portalURL).origin;

// Keep a capture tied to its original file input, even when Streamlit rerenders.
export const installCameraButtons = `
(() => {
  if (location.origin !== ${JSON.stringify(portalOrigin)} || window.alumexCameraInstalled) return;
  window.alumexCameraInstalled = true;
  const inputs = new WeakSet();
  let sequence = 0;
  let pending;
  window.attachOdometerPhoto = (token, encoded) => {
    if (!pending || pending.token !== token || !pending.input.isConnected) return false;
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'odometer.jpg', {type: 'image/jpeg'}));
    pending.input.files = transfer.files;
    pending.input.dispatchEvent(new Event('change', {bubbles: true}));
    pending = null;
    return true;
  };
  function refresh() {
    for (const widget of document.querySelectorAll('[data-testid="stFileUploader"]')) {
      const input = widget.querySelector('input[type=file]');
      if (!input || inputs.has(input) || !/odometer/i.test(widget.textContent)) continue;
      inputs.add(input);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Use phone camera';
      button.style.cssText = 'padding:10px 16px;min-height:44px;background:#145065;color:white;border:0;border-radius:8px;font:inherit;margin:6px 0';
      button.onclick = () => {
        const token = String(++sequence) + '-' + Date.now();
        pending = {input, token};
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'camera',token}));
      };
      widget.appendChild(button);
    }
  }
  refresh();
  new MutationObserver(refresh).observe(document.body, {childList:true,subtree:true});
})();true;`;
