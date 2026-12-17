const form = document.querySelector("#invoice-form");
const input = document.querySelector("#identificacao");
const message = document.querySelector("#validation-message");
const typeOptions = document.querySelectorAll('input[name="tipo"]');

const digitsOnly = (value) => value.replace(/\D/g, "");

const API_URL = "https://s18hw00w-3000.brs.devtunnels.ms";


let creatingPayment = false;

function selectedType() {
  return document.querySelector('input[name="tipo"]:checked').value;
}

function formatCpf(value) {
  return value
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2")
    .slice(0, 14);
}

function formatCnpj(value) {
  return value
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
    .slice(0, 18);
}

function formatPhone(value) {
  const digits = value.slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  const prefixLength = digits.length === 11 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 2 + prefixLength)}-${digits.slice(2 + prefixLength)}`;
}

function isValidCpf(cpf) {
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calculateDigit = (length) => {
    const sum = cpf
      .slice(0, length)
      .split("")
      .reduce(
        (total, digit, index) => total + Number(digit) * (length + 1 - index),
        0,
      );
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return (
    calculateDigit(9) === Number(cpf[9]) &&
    calculateDigit(10) === Number(cpf[10])
  );
}

function isValidCnpj(cnpj) {
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calculateDigit = (base, weights) => {
    const sum = base
      .split("")
      .reduce(
        (total, digit, index) => total + Number(digit) * weights[index],
        0,
      );
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const firstDigit = calculateDigit(
    cnpj.slice(0, 12),
    [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );
  const secondDigit = calculateDigit(
    cnpj.slice(0, 12) + firstDigit,
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );
  return firstDigit === Number(cnpj[12]) && secondDigit === Number(cnpj[13]);
}

function validate() {
  const digits = digitsOnly(input.value);
  if (!digits) return "Digite seu CPF, CNPJ ou celular.";

  if (selectedType() === "celular") {
    if (digits.length !== 10 && digits.length !== 11)
      return "Digite um telefone com DDD (10 ou 11 números).";
    if (
      /^(\d)\1+$/.test(digits) ||
      Number(digits.slice(0, 2)) < 11 ||
      Number(digits.slice(0, 2)) > 99
    )
      return "Digite um telefone válido com DDD.";
    return "";
  }

  if (digits.length === 11 && isValidCpf(digits)) return "";
  if (digits.length === 14 && isValidCnpj(digits)) return "";
  return "Digite um CPF ou CNPJ válido.";
}

function updateInputMode() {
  const isPhone = selectedType() === "celular";
  input.value = "";
  input.placeholder = isPhone
    ? "Digite o celular com DDD"
    : "Digite o CPF ou CNPJ";
  input.setAttribute("aria-label", isPhone ? "Celular com DDD" : "CPF ou CNPJ");
  input.removeAttribute("aria-invalid");
  message.textContent = "";
  message.className = "validation-message";
}

typeOptions.forEach((option) =>
  option.addEventListener("change", updateInputMode),
);

input.addEventListener("input", () => {
  const digits = digitsOnly(input.value);
  input.value =
    selectedType() === "celular"
      ? formatPhone(digits)
      : digits.length > 11
        ? formatCnpj(digits.slice(0, 14))
        : formatCpf(digits.slice(0, 11));
  input.removeAttribute("aria-invalid");
  message.textContent = "";
  message.className = "validation-message";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const error = validate();

  message.textContent = error || "Número válido.";
  message.className = `validation-message ${error ? "error" : "success"}`;

  if (error) {
    input.setAttribute("aria-invalid", "true");
    return;
  }

  input.removeAttribute("aria-invalid");

  try {
    const payment = await createPixPayment();

    // Guarda os dados do pagamento para a próxima página.
    sessionStorage.setItem("pixPayment", JSON.stringify(payment));

    // Navega na mesma aba.
    window.location.href = "pix.html";
  } catch (error) {
    message.textContent = error.message;
    message.className = "validation-message error";
  }
});


async function createPixPayment() {
  if (creatingPayment) {
    throw new Error("Aguarde o processamento.");
  }

  creatingPayment = true;

  message.textContent = "Gerando seu Pix...";
  message.className = "validation-message";

  try {
    const response = await fetch(`${API_URL}/api/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Não foi possível gerar o Pix."
      );
    }

    const payment = result.data;

    if (!payment?.pix_copia_cola || !payment?.qr_code_base64) {
      throw new Error("A API não retornou os dados completos do Pix.");
    }

    return {
      id: payment.id,
      status: payment.status,
      amount: payment.amount,
      pix_copia_cola: payment.pix_copia_cola,
      qr_code_base64: payment.qr_code_base64,
      expires_at: payment.expires_at,
    };

  } finally {
    creatingPayment = false;
  }
}
