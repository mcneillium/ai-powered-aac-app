// React Native Web implements Alert.alert as a no-op. Use a real modal for
// consent, editing and deletion. Esc closes without selecting any action.
import { Alert } from 'react-native';
import App from './App.js';

function showDialog(title, message, buttons, options) {
  const dialog = document.createElement('dialog');
  dialog.style.cssText = 'box-sizing:border-box;width:min(92vw,440px);max-height:85vh;overflow:auto;border:2px solid #354966;border-radius:18px;padding:24px;font:1rem/1.55 system-ui;color:CanvasText;background:Canvas;overflow-wrap:anywhere';
  const heading = document.createElement('h2');
  heading.textContent = title;
  heading.style.marginTop = '0';
  dialog.setAttribute('aria-label', title);
  dialog.append(heading);
  const description = document.createElement('p');
  description.textContent = message || '';
  dialog.append(description);
  const choices = buttons?.length ? buttons : [{ text: 'OK' }];
  const cancel = choices.find(button => button.style === 'cancel');
  let handled = false;
  function finish(action) {
    if (handled) return;
    handled = true;
    dialog.close();
    dialog.remove();
    action?.();
  }
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    finish(cancel?.onPress || options?.onDismiss);
  });
  for (const choice of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = choice.text || 'OK';
    button.style.cssText = 'display:block;width:100%;min-height:48px;font:inherit;margin-top:10px;border:0;border-radius:10px;cursor:pointer;color:white;background:' +
      (choice.style === 'destructive' ? '#a1232b' : '#233f9b');
    button.addEventListener('click', () => finish(choice.onPress));
    dialog.append(button);
    if (choice === cancel) button.autofocus = true;
  }
  document.body.append(dialog);
  dialog.showModal();
}

Alert.alert = showDialog;
export default App;
