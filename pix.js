
const API_URL = 'https://s18hw00w-3000.brs.devtunnels.ms';

// Elementos do pagamento
const pixPayment = document.querySelector('#pix-payment');
const pixQrCode = document.querySelector('#pix-qrcode');
const pixCopiaCola = document.querySelector('#pix-copia-cola');
const pixStatus = document.querySelector('#pix-status');
const copyPixButton = document.querySelector('#copy-pix');

// Mensagens finais
const paymentSuccess = document.querySelector('#payment-success');
const paymentFinished = document.querySelector('#payment-finished');
const finishedMessage = document.querySelector('#finished-message');

let checkingPayment = false;
let pollingActive = true;

// Recupera os dados salvos na página anterior
const storedPayment = sessionStorage.getItem('pixPayment');

if (!storedPayment) {
  showError('Nenhum pagamento foi encontrado.');
} else {
  try {
    const payment = JSON.parse(storedPayment);

    if (
      !payment.id ||
      !payment.pix_copia_cola ||
      !payment.qr_code_base64
    ) {
      throw new Error('Dados do pagamento incompletos.');
    }

    // Exibe o código Pix
    pixCopiaCola.value = payment.pix_copia_cola;

    // Exibe o QR Code
    const qrCode = payment.qr_code_base64;

    pixQrCode.src = qrCode.startsWith('data:')
      ? qrCode
      : `data:image/png;base64,${qrCode}`;

    // Inicia a consulta do pagamento
    checkPaymentStatus(payment.id);

  } catch (error) {
    console.error('Erro ao carregar pagamento:', error);
    showError('Não foi possível carregar os dados do Pix.');
  }
}

// Consulta o status no backend
async function checkPaymentStatus(paymentId) {
  if (!pollingActive || checkingPayment) return;

  checkingPayment = true;

  try {
    const response = await fetch(
      `${API_URL}/api/checkout/${encodeURIComponent(paymentId)}/status`
    );

    const result = await response.json();

    if (!response.ok) {
      if (response.status === 404) {
        pollingActive = false;
        showError('Pagamento não encontrado.');
        return;
      }

      throw new Error(
        result.message || 'Erro ao consultar pagamento.'
      );
    }

    const status = result.data.status;

    if (status === 'paid') {
      showPaymentSuccess();
      return;
    }

    if (status === 'expired' || status === 'cancelled') {
      showPaymentFinished(status);
      return;
    }

    pixStatus.textContent = 'Aguardando confirmação do pagamento...';

  } catch (error) {
    console.error('Erro ao consultar pagamento:', error);

    pixStatus.textContent =
      'Não foi possível atualizar o status. Tentando novamente...';

  } finally {
    checkingPayment = false;
  }

  // Continua consultando a cada 5 segundos
  if (pollingActive) {
    setTimeout(() => checkPaymentStatus(paymentId), 5000);
  }
}

// Pagamento confirmado
function showPaymentSuccess() {
  pollingActive = false;

  pixPayment.hidden = true;
  paymentFinished.hidden = true;
  paymentSuccess.hidden = false;

  pixStatus.textContent = '';

  sessionStorage.removeItem('pixPayment');
}

// Pagamento expirado ou cancelado
function showPaymentFinished(status) {
  pollingActive = false;

  pixPayment.hidden = true;
  paymentSuccess.hidden = true;
  paymentFinished.hidden = false;

  finishedMessage.textContent = status === 'expired'
    ? 'Este Pix expirou. Gere um novo pagamento para continuar.'
    : 'Este pagamento foi cancelado. Gere um novo pagamento para continuar.';

  pixStatus.textContent = '';

  sessionStorage.removeItem('pixPayment');
}

// Erros ao carregar os dados
function showError(message) {
  pollingActive = false;

  pixPayment.hidden = true;
  copyPixButton.disabled = true;

  pixStatus.textContent = message;
}

// Copiar código Pix
copyPixButton.addEventListener('click', async () => {
  if (!pixCopiaCola.value) return;

  try {
    await navigator.clipboard.writeText(pixCopiaCola.value);
    pixStatus.textContent = 'Código Pix copiado!';

  } catch {
    pixStatus.textContent = 'Não foi possível copiar o código.';
  }
});
