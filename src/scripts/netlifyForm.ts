function showMessage(alertBox: HTMLElement, kind: 'success' | 'error', message: string) {
  alertBox.className = kind === 'success'
    ? 'p-4 rounded-md text-sm font-medium bg-[#FDF6F0] text-[#1A1A1E] border border-[#C85A17]/30'
    : 'p-4 rounded-md text-sm font-medium bg-red-50 text-red-800 border border-red-200';
  alertBox.textContent = message;
  alertBox.setAttribute('role', kind === 'success' ? 'status' : 'alert');
  alertBox.classList.remove('hidden');
}

export function bindNetlifyForm(
  form: HTMLFormElement,
  alertBox: HTMLElement,
  messages: { success: string; error: string },
  onSuccess?: () => void,
) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const honeypot = form.querySelector<HTMLInputElement>('input[name="bot-field"]');
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const label = button?.querySelector('span') ?? button;
    const originalLabel = label?.textContent ?? '';

    if (honeypot && honeypot.value.trim() !== '') {
      showMessage(alertBox, 'success', messages.success);
      form.reset();
      onSuccess?.();
      return;
    }

    if (button) button.disabled = true;
    if (label) label.textContent = 'Sending…';

    const body = new URLSearchParams();
    new FormData(form).forEach((value, key) => {
      body.append(key, String(value));
    });

    try {
      const response = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      if (!response.ok) {
        throw new Error(`Form post failed: ${response.status}`);
      }
      showMessage(alertBox, 'success', messages.success);
      form.reset();
      onSuccess?.();
    } catch {
      showMessage(alertBox, 'error', messages.error);
    } finally {
      if (button) button.disabled = false;
      if (label) label.textContent = originalLabel;
    }
  });
}
