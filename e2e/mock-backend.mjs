/**
 * Servidor HTTP Mock BFF/API para testes E2E com Playwright.
 *
 * Simula a API do commerce-core de forma determinística, veloz e sem dependência
 * de banco de dados ou serviços externos (Supabase, Asaas, Mercado Pago, ViaCEP).
 */
import http from 'node:http';
import { URL } from 'node:url';

const PORT = Number(process.env.MOCK_PORT || 3099);

// Estado inicial mockado
let cart = {
  items: [],
  itemsSubtotalCents: 0,
  itemCount: 0,
};

const defaultProduct = {
  id: 'prod-camiseta-basica',
  name: 'Camiseta Básica',
  slug: 'camiseta-basica',
  description: 'Algodão pesado 240g, corte reto e gola reforçada.',
  priceCents: 14990,
  status: 'ACTIVE',
  weightGrams: 240,
  heightCm: 5,
  widthCm: 20,
  lengthCm: 30,
  categories: [{ id: 'cat-camisetas', name: 'Camisetas', slug: 'camisetas' }],
  category: { id: 'cat-camisetas', name: 'Camisetas', slug: 'camisetas' },
  stockQuantity: 30,
  imageUrls: [],
  createdAt: '2026-08-01T12:00:00.000Z',
  updatedAt: '2026-08-01T12:00:00.000Z',
  variants: [
    { id: 'var-p', label: 'P', stockQuantity: 10, isArchived: false, weightGrams: 240, heightCm: 5, widthCm: 20, lengthCm: 30 },
    { id: 'var-m', label: 'M', stockQuantity: 15, isArchived: false, weightGrams: 240, heightCm: 5, widthCm: 20, lengthCm: 30 },
    { id: 'var-g', label: 'G', stockQuantity: 5, isArchived: false, weightGrams: 240, heightCm: 5, widthCm: 20, lengthCm: 30 },
    { id: 'var-gg', label: 'GG', stockQuantity: 0, isArchived: false, weightGrams: 240, heightCm: 5, widthCm: 20, lengthCm: 30 },
  ],
};

const size = { isArchived: false, weightGrams: 240, heightCm: 5, widthCm: 20, lengthCm: 30 };
const storage = 'https://mock.supabase.co/storage/v1/object/public/produtos';

/** Peça com as três fotos da PDP, em um host que a loja aceita. */
const photographedProduct = {
  ...defaultProduct,
  id: 'prod-moletom-careca-preto',
  name: 'Moletom Careca Preto',
  slug: 'moletom-careca-preto',
  description: 'Moletom de algodão pesado, sem capuz.',
  priceCents: 32990,
  categories: [{ id: 'cat-moletons', name: 'Moletons', slug: 'moletons' }],
  category: { id: 'cat-moletons', name: 'Moletons', slug: 'moletons' },
  stockQuantity: 12,
  imageUrls: [`${storage}/moletom-1.jpg`, `${storage}/moletom-2.jpg`, `${storage}/moletom-3.jpg`],
  variants: [
    { id: 'var-moletom-p', label: 'P', stockQuantity: 4, ...size },
    { id: 'var-moletom-m', label: 'M', stockQuantity: 8, ...size },
  ],
};

/** Peça com foto em um host que a loja NÃO aceita: tem que virar bloco de cor. */
const unknownHostProduct = {
  ...defaultProduct,
  id: 'prod-bone-aba-curva-preto',
  name: 'Boné Aba Curva Preto',
  slug: 'bone-aba-curva-preto',
  description: 'Boné de sarja com fecho de metal.',
  priceCents: 11990,
  categories: [{ id: 'cat-acessorios', name: 'Acessórios', slug: 'acessorios' }],
  category: { id: 'cat-acessorios', name: 'Acessórios', slug: 'acessorios' },
  stockQuantity: 2,
  imageUrls: ['https://host-nao-liberado.test/bone.jpg'],
  variants: [{ id: 'var-bone', label: 'Único', stockQuantity: 2, ...size }],
};

// Gestão de acesso: as contas e o que a API recusa.
const ROLE_PERMISSIONS = {
  customer: [],
  operator: [
    'products.read', 'orders.read', 'orders.update_status', 'customers.read',
    'coupons.read', 'reports.read', 'integrations.read', 'integrations.manage',
  ],
  admin: ['products.read', 'products.create', 'orders.read', 'staff.manage'],
};

const account = (id, email, name, role, granted = []) => ({
  id,
  email,
  name,
  role,
  directPermissions: granted.map((permission) => ({
    permission,
    grantedAt: '2026-08-02T12:00:00.000Z',
    grantedById: 'user-dona',
  })),
  emailVerifiedAt: '2026-08-01T12:00:00.000Z',
  createdAt: '2026-08-01T12:00:00.000Z',
});

/** A dona é a única com `staff.manage`, e o tem como concessão avulsa. */
const seedStaff = () => [
  account('user-dona', 'dona@avesso.test', 'Dona AVESSO', 'operator', ['staff.manage']),
  account('user-joana', 'joana@avesso.test', 'Joana Lima', 'operator', ['products.create']),
  // A API recusa com 403 qualquer escrita nesta conta: é o acesso retirado com a tela aberta.
  account('user-revogado', 'rui@avesso.test', 'Rui Prado', 'operator', ['products.delete']),
  account('user-ana', 'ana@avesso.test', null, 'customer'),
];

/** Gente o bastante para a lista passar da primeira página, sempre no fim dela. */
const moreStaff = (count) =>
  Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return account(`user-z${n}`, `z${n}@avesso.test`, `Pessoa ${n}`, 'customer', ['orders.read']);
  });

let staff = seedStaff();

const OPERATOR = account('user-admin', 'operador@avesso.test', 'Operadora AVESSO', 'operator');
/** Pode também cancelar e reembolsar, que o papel de operação não inclui. */
const MANAGER = account('user-gerente', 'gerente@avesso.test', 'Gerente AVESSO', 'operator', ['orders.cancel', 'orders.refund']);
/** Cuida do catálogo inteiro. */
const EDITOR = account('user-editora', 'editora@avesso.test', 'Editora AVESSO', 'operator', ['products.create', 'products.update', 'products.delete']);
/** Abre quase todas as telas do painel e não muda nada em nenhuma. */
const READER = account('user-leitura', 'leitura@avesso.test', 'Leitura AVESSO', 'customer', ['products.read', 'orders.read', 'reports.read', 'integrations.read']);
const PANEL = [OPERATOR, MANAGER, EDITOR, READER];
const CUSTOMER = account('user-cust', 'cliente@avesso.test', 'Marina Duarte', 'customer');

/** Quem assina a requisição. O token carrega só o id, e as permissões são lidas na hora. */
function caller(req) {
  const id = (req.headers.authorization || '').replace('Bearer mock-token-', '');
  return [...staff, ...PANEL, CUSTOMER].find((a) => a.id === id);
}

function may(req, permission) {
  const account = caller(req);
  return Boolean(account) && withPermissions(account).effectivePermissions.includes(permission);
}

/** A permissão que a API pede para escrever no catálogo, ou null se não é uma escrita dele. */
function catalogueWrite(method, path) {
  if (method === 'GET' || !/^\/(products|categories)(\/|$)/.test(path)) return null;
  if (method === 'DELETE' || path.endsWith('/archive')) return 'products.delete';
  return method === 'POST' && !path.endsWith('/variants') ? 'products.create' : 'products.update';
}

function withPermissions(entry) {
  const rolePermissions = ROLE_PERMISSIONS[entry.role];
  return {
    ...entry,
    rolePermissions,
    effectivePermissions: [
      ...new Set([...rolePermissions, ...entry.directPermissions.map((g) => g.permission)]),
    ],
  };
}

let tokensExpired = false;

let products = [defaultProduct, photographedProduct, unknownHostProduct];

const SORTERS = {
  price_asc: (a, b) => a.priceCents - b.priceCents,
  price_desc: (a, b) => b.priceCents - a.priceCents,
  name_asc: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
};

/** Filtra, ordena e pagina como o GET /products de verdade. */
function findProducts(query) {
  const search = (query.get('search') ?? '').toLowerCase();
  const category = query.get('category');
  const status = query.get('status') ?? 'ACTIVE';
  const min = Number(query.get('minPriceCents') ?? 0);
  const max = Number(query.get('maxPriceCents') ?? Infinity);
  const page = Number(query.get('page') ?? 1);
  const perPage = Number(query.get('perPage') ?? 20);

  const found = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search) &&
      (!category || p.categories.some((c) => c.slug === category)) &&
      (status === 'all' || p.status === status) &&
      p.priceCents >= min &&
      p.priceCents <= max,
  );
  const sorter = SORTERS[query.get('sort')];

  if (sorter) found.sort(sorter);

  return {
    items: found.slice((page - 1) * perPage, page * perPage),
    total: found.length,
    page,
    perPage,
  };
}

let orders = [
  {
    id: 'ord-1001',
    status: 'CREATED',
    totalCents: 49970,
    itemsSubtotalCents: 47980,
    shippingCents: 1990,
    shippingOptionCode: 'padrao-sudeste',
    shippingCarrier: 'Correios',
    shippingEtaDays: 5,
    paymentMethod: 'PIX',
    pixPayload: '00020126580014br.gov.bcb.pix2536e2e-pix-copia-e-cola-test-payload5204000053039865405169.805802BR5912AVESSO STORE6009SAO PAULO62070503***6304ABCD',
    shippingLine1: 'Rua Aurora, 148',
    shippingLine2: 'Apto 42',
    shippingCity: 'São Paulo',
    shippingState: 'SP',
    shippingPostalCode: '01310-200',
    shippingMethodName: 'Entrega padrão',
    shippingMethodCode: 'padrao-sudeste',
    buyerName: 'Marina Duarte',
    buyerEmail: 'cliente@avesso.test',
    paidAt: null,
    shippedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    refundedAt: null,
    shippingAddress: {
      street: 'Rua Aurora',
      number: '148',
      complement: 'Apto 42',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      postalCode: '01310-200',
    },
    buyer: {
      id: 'user-cust',
      name: 'Marina Duarte',
      email: 'cliente@avesso.test',
    },
    items: [
      {
        productId: 'prod-camiseta-basica',
        variantId: 'var-m',
        productName: 'Camiseta Básica',
        variantLabel: 'M',
        unitPriceCents: 14990,
        quantity: 1,
      },
      {
        productId: 'prod-moletom-careca-preto',
        variantId: 'var-moletom-p',
        productName: 'Moletom Careca Preto',
        variantLabel: 'P',
        unitPriceCents: 32990,
        quantity: 1,
      },
    ],
    createdAt: new Date().toISOString(),
  },
];

/** Um pedido já despachado, fora das listas, para a tela com rastreio. */
const shippedOrder = {
  ...orders[0],
  id: 'ord-0900',
  status: 'SHIPPED',
  paymentMethod: 'CREDIT_CARD',
  pixPayload: null,
  paidAt: '2026-08-02T12:00:00.000Z',
  shippedAt: '2026-08-03T12:00:00.000Z',
  trackingCode: 'BR123456789BR',
  trackingUrl: 'https://rastreamento.correios.com.br/BR123456789BR',
};

// Formas de pagamento desta loja, que cada teste pode trocar.
const DEFAULT_PAYMENTS = {
  methods: ['PIX', 'CREDIT_CARD'],
  requiresBuyerDocument: ['PIX'],
  /** Falso: GET /payments/methods responde 503. */
  listed: true,
  /** Falso: o gateway caiu, e o pedido nasce sem como pagar. */
  gatewayUp: true,
  /** O que houve com a cobrança aberta: 'open', 'paid' ou 'gateway-off'. */
  session: 'open',
  /** Quando a cobrança de um gateway desligado deixa de poder ser paga. */
  retryAfter: undefined,
};
let payments = DEFAULT_PAYMENTS;

/** A cobrança aberta de cada pedido, por id. */
const sessions = new Map();

const PIX_PAYLOAD = '00020126580014br.gov.bcb.pix2536e2e-pix-copia-e-cola-test-payload5204000053039865405169.805802BR5912AVESSO STORE6009SAO PAULO62070503***6304ABCD';
const PIX_QR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** A recusa que a API dá à forma de pagamento, ou null. */
function paymentRefusal({ paymentMethod, buyerDocument }) {
  if (!payments.methods.includes(paymentMethod)) {
    return [503, { statusCode: 503, error: 'Service Unavailable', code: 'PAYMENT_METHOD_UNAVAILABLE', message: 'No gateway' }];
  }
  if (buyerDocument !== undefined && !/^(\d{11}|[0-9A-Z]{12}\d{2})$/.test(buyerDocument)) {
    return [400, { statusCode: 400, error: 'Bad Request', message: ['buyerDocument must be a valid CPF or CNPJ'] }];
  }
  if (payments.requiresBuyerDocument.includes(paymentMethod) && !buyerDocument) {
    return [400, { statusCode: 400, error: 'Bad Request', code: 'BUYER_DOCUMENT_REQUIRED', message: 'Document required' }];
  }
  return null;
}

/** Abre a cobrança do pedido. A página do gateway aqui é a volta dele para a loja. */
function openPayment(order, paymentMethod) {
  const isPix = paymentMethod === 'PIX';
  const url = isPix ? null : `http://localhost:5173/checkout/success?order=${order.id}`;
  Object.assign(order, {
    paymentMethod,
    paymentUrl: url,
    pixPayload: isPix ? PIX_PAYLOAD : null,
    pixQrCode: isPix ? PIX_QR : null,
  });
  const payment = { mode: 'hosted', url, clientSecret: null, expiresAt: '2027-12-31T00:00:00.000Z' };
  sessions.set(order.id, { paymentMethod, payment });
  return payment;
}

/** O que POST /orders/:id/pay responde, na ordem em que a API decide. */
function payOrder(order, body) {
  const conflict = (extra) => [409, { statusCode: 409, error: 'Conflict', message: 'Cannot be paid', ...extra }];
  if (order.status !== 'CREATED') return conflict();

  const paymentMethod = body.paymentMethod ?? order.paymentMethod;
  const open = sessions.get(order.id);
  if (open && payments.session === 'paid') return conflict({ code: 'PAYMENT_AWAITING_CONFIRMATION' });
  if (open && payments.session === 'gateway-off') {
    return conflict({ code: 'PAYMENT_GATEWAY_OFF', retryAfter: payments.retryAfter });
  }
  // A cobrança que já existe volta como está, sem pedir o documento de novo.
  if (open?.paymentMethod === paymentMethod) return [200, { ...order, payment: open.payment }];

  const refusal = paymentRefusal({ ...body, paymentMethod });
  if (refusal) return refusal;
  const payment = openPayment(order, paymentMethod);
  return [200, { ...order, payment }];
}

function updateCartTotals() {
  cart.itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  cart.itemsSubtotalCents = cart.items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
}

function sendJson(res, statusCode, data) {
  const json = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(json),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cookie',
  });
  res.end(json);
}

async function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

/** Vendas grandes o bastante para apertar a tela do celular. */
const SOLD = {
  revenueCents: 987654321,
  itemsSubtotalCents: 975308642,
  shippingCents: 12345679,
  orderCount: 12345,
};
const NOTHING_SOLD = { revenueCents: 0, itemsSubtotalCents: 0, shippingCents: 0, orderCount: 0 };

/** Os quatro relatórios. Uma janela que termina antes de 2020 não teve venda. */
function report(path, query) {
  if (path === '/reports/carts') return { unitCount: 3, lineCount: 2, cartCount: 1 };

  const quiet = (query.get('to') ?? '9999') < '2020';

  if (path === '/reports/revenue') {
    const totals = quiet ? NOTHING_SOLD : SOLD;
    return {
      from: `${query.get('from') ?? '2026-11-30'}T00:00:00.000Z`,
      to: `${query.get('to') ?? '2026-12-28'}T00:00:00.000Z`,
      granularity: query.get('granularity') ?? 'week',
      timeZone: 'America/Sao_Paulo',
      buckets: [
        { periodStart: '2026-11-30', ...NOTHING_SOLD },
        { periodStart: '2026-12-07', ...totals },
      ],
      totals,
    };
  }

  return { items: [], total: 0, page: 1, perPage: 6 };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = parsedUrl.pathname;
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cookie',
    });
    return res.end();
  }

  // Healthcheck
  if (path === '/' || path === '/health') {
    return sendJson(res, 200, { status: 'ok', mock: true });
  }

  const needs = catalogueWrite(method, path);
  if (needs && !may(req, needs)) {
    return sendJson(res, 403, { statusCode: 403, message: 'Forbidden', error: 'Forbidden' });
  }

  // Categorias
  if (path === '/categories' && method === 'GET') {
    return sendJson(res, 200, products.map((p) => ({ ...p.categories[0], productCount: 1 })));
  }

  // Produtos (listagem)
  if (path === '/products' && method === 'GET') {
    if (parsedUrl.searchParams.has('status') && !may(req, 'products.read')) {
      return sendJson(res, 403, { statusCode: 403, message: 'Forbidden', error: 'Forbidden' });
    }
    return sendJson(res, 200, findProducts(parsedUrl.searchParams));
  }

  // Produto específico (slug ou id)
  if (path.startsWith('/products/') && method === 'GET' && !path.includes('/variants/')) {
    const slugOrId = path.replace('/products/', '');
    const found = products.find((p) => p.slug === slugOrId || p.id === slugOrId);
    if (!found) {
      return sendJson(res, 404, { code: 'PRODUCT_NOT_FOUND', message: 'Produto não encontrado' });
    }
    return sendJson(res, 200, found);
  }

  // Atualizar variante de produto (Admin)
  if (path.startsWith('/products/') && path.includes('/variants/') && method === 'PATCH') {
    const parts = path.split('/');
    const prodId = parts[2];
    const varId = parts[4];
    const body = await parseBody(req);
    const prod = products.find((p) => p.id === prodId || p.slug === prodId);
    if (prod) {
      const variant = prod.variants.find((v) => v.id === varId);
      if (variant) {
        if (typeof body.stockQuantity === 'number') variant.stockQuantity = body.stockQuantity;
        if (typeof body.isArchived === 'boolean') variant.isArchived = body.isArchived;
        return sendJson(res, 200, variant);
      }
    }
    return sendJson(res, 404, { message: 'Variante não encontrada' });
  }

  // Um token que a API passa a recusar, até a sessão ser renovada.
  if (path === '/__expire-tokens' && method === 'POST') {
    tokensExpired = true;
    return sendJson(res, 200, {});
  }

  if (path === '/auth/refresh' && method === 'POST') {
    const { refreshToken } = await parseBody(req);
    tokensExpired = false;
    return sendJson(res, 200, {
      accessToken: refreshToken.replace('mock-refresh-', 'mock-token-'),
      refreshToken,
    });
  }

  if (tokensExpired && req.headers.authorization) {
    return sendJson(res, 401, { statusCode: 401, error: 'Unauthorized', message: 'Unauthorized' });
  }

  // Autenticação (Login)
  if (path === '/auth/login' && method === 'POST') {
    const body = await parseBody(req);
    if (body.email === 'novo@avesso.test') {
      return sendJson(res, 403, { statusCode: 403, error: 'Forbidden', code: 'EMAIL_NOT_VERIFIED', message: 'E-mail not verified' });
    }
    const who = [...staff, ...PANEL].find((a) => a.email === body.email) ?? CUSTOMER;

    return sendJson(res, 200, {
      accessToken: `mock-token-${who.id}`,
      refreshToken: `mock-refresh-${who.id}`,
    });
  }

  if (path === '/auth/resend-verification' && method === 'POST') {
    res.writeHead(204);
    return res.end();
  }

  // Perfil do usuário atual
  if (path === '/auth/me' && method === 'GET') {
    const who = caller(req);

    if (!who) return sendJson(res, 401, { statusCode: 401, message: 'Unauthorized', error: 'Unauthorized' });

    const me = withPermissions(who);
    return sendJson(res, 200, {
      id: me.id,
      email: me.email,
      name: me.name,
      role: me.role,
      permissions: me.effectivePermissions,
      createdAt: me.createdAt,
    });
  }

  // Gestão de acesso
  if (path === '/__reset-staff' && method === 'POST') {
    staff = [...seedStaff(), ...moreStaff(Number(parsedUrl.searchParams.get('more') ?? 0))];
    return sendJson(res, 200, {});
  }

  if (path === '/staff' || path.startsWith('/staff/')) {
    if (!may(req, 'staff.manage')) {
      return sendJson(res, 403, { message: 'Forbidden' });
    }

    if (path === '/staff' && method === 'GET') {
      const email = parsedUrl.searchParams.get('email');
      const items = staff
        .filter((a) => (email ? a.email === email : a.role !== 'customer' || a.directPermissions.length > 0))
        .sort((a, b) => a.email.localeCompare(b.email))
        .map(withPermissions);
      const page = Number(parsedUrl.searchParams.get('page') ?? 1);
      const perPage = Number(parsedUrl.searchParams.get('perPage') ?? 20);
      return sendJson(res, 200, {
        items: items.slice((page - 1) * perPage, page * perPage),
        total: items.length,
        page,
        perPage,
      });
    }

    const [, , userId, kind, key] = path.split('/');
    const target = staff.find((a) => a.id === userId);
    const body = await parseBody(req);
    const self = userId === caller(req).id;

    if (!target) return sendJson(res, 404, { message: 'No account with that id' });
    if (userId === 'user-revogado') return sendJson(res, 403, { message: 'Forbidden' });

    if (kind === 'role' && method === 'PATCH') {
      if (self) return sendJson(res, 409, { message: 'Not your own role' });
      target.role = body.role;
    } else if (method === 'POST') {
      if (self) return sendJson(res, 409, { message: 'Not to yourself' });
      target.directPermissions.push({
        permission: body.permission,
        grantedAt: new Date().toISOString(),
        grantedById: 'user-dona',
      });
    } else if (method === 'DELETE') {
      if (!target.directPermissions.some((g) => g.permission === key)) {
        return sendJson(res, 404, { message: 'No direct grant' });
      }
      if (self && key === 'staff.manage') {
        return sendJson(res, 409, { message: 'Nobody would hold staff.manage' });
      }
      target.directPermissions = target.directPermissions.filter((g) => g.permission !== key);
    }

    return sendJson(res, 200, withPermissions(target));
  }

  // Formas de pagamento
  if (path === '/__payments' && method === 'POST') {
    payments = { ...DEFAULT_PAYMENTS, ...(await parseBody(req)) };
    return sendJson(res, 200, payments);
  }

  if (path === '/payments/methods' && method === 'GET') {
    return payments.listed
      ? sendJson(res, 200, {
          methods: payments.methods,
          requiresBuyerDocument: payments.requiresBuyerDocument,
        })
      : sendJson(res, 503, { statusCode: 503, error: 'Service Unavailable', message: 'down' });
  }

  // Muda o estoque de um tamanho que está na sacola; sem número, esgota
  if (path === '/__sell-out' && method === 'POST') {
    const { variantId, stockQuantity = 0 } = await parseBody(req);
    cart.items.find((i) => i.variantId === variantId).variant.stockQuantity = stockQuantity;
    return sendJson(res, 200, cart);
  }

  // Sacola (Cart)
  if (path === '/cart' && method === 'GET') {
    return sendJson(res, 200, cart);
  }

  if (path === '/cart' && method === 'DELETE') {
    cart.items = [];
    updateCartTotals();
    return sendJson(res, 200, cart);
  }

  if (path === '/cart/items' && method === 'POST') {
    const body = await parseBody(req);
    const variantId = body.variantId;
    const quantity = body.quantity || 1;

    let targetVariant = null;
    let targetProduct = null;
    for (const p of products) {
      const v = p.variants.find((varItem) => varItem.id === variantId);
      if (v) {
        targetVariant = v;
        targetProduct = p;
        break;
      }
    }

    if (!targetVariant) {
      targetVariant = { id: variantId, label: 'M', stockQuantity: 10 };
      targetProduct = defaultProduct;
    }

    const held = cart.items.find((i) => i.variantId === variantId)?.quantity ?? 0;
    if (held + quantity > 999) {
      return sendJson(res, 409, { statusCode: 409, error: 'Conflict', message: 'A cart can hold at most 999 units of the same size' });
    }

    const existingIndex = cart.items.findIndex((i) => i.variantId === variantId);
    if (existingIndex >= 0) {
      cart.items[existingIndex].quantity += quantity;
    } else {
      cart.items.push({
        variantId,
        quantity,
        priceCents: targetProduct.priceCents,
        product: {
          id: targetProduct.id,
          name: targetProduct.name,
          slug: targetProduct.slug,
          priceCents: targetProduct.priceCents,
          status: targetProduct.status,
        },
        variant: {
          id: targetVariant.id,
          label: targetVariant.label,
          stockQuantity: targetVariant.stockQuantity,
        },
      });
    }

    updateCartTotals();
    return sendJson(res, 201, cart);
  }

  if (path.startsWith('/cart/items/') && method === 'PATCH') {
    const variantId = path.replace('/cart/items/', '');
    const body = await parseBody(req);
    const item = cart.items.find((i) => i.variantId === variantId);
    if (item) {
      item.quantity = body.quantity;
      updateCartTotals();
      return sendJson(res, 200, cart);
    }
    return sendJson(res, 404, { message: 'Item não encontrado na sacola' });
  }

  if (path.startsWith('/cart/items/') && method === 'DELETE') {
    const variantId = path.replace('/cart/items/', '');
    cart.items = cart.items.filter((i) => i.variantId !== variantId);
    updateCartTotals();
    return sendJson(res, 200, cart);
  }

  // Consulta de CEP
  if (path.startsWith('/shipping/cep/') && method === 'GET') {
    const cep = path.replace('/shipping/cep/', '').replace(/\D/g, '');
    return sendJson(res, 200, {
      postalCode: `${cep.slice(0, 5)}-${cep.slice(5, 8)}`,
      street: 'Rua Aurora',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    });
  }

  // Cotação de Frete
  if (path === '/shipping/quote' && method === 'POST') {
    const subtotal = cart.itemsSubtotalCents || 14990;
    return sendJson(res, 200, {
      options: [
        {
          code: 'padrao-sudeste',
          label: 'Entrega padrão',
          carrier: 'Correios',
          priceCents: 1990,
          estimatedDays: 5,
          orderTotalCents: subtotal + 1990,
        },
        {
          code: 'expresso-sudeste',
          label: 'Entrega expressa',
          carrier: 'Sedex',
          priceCents: 2990,
          estimatedDays: 2,
          orderTotalCents: subtotal + 2990,
        },
      ],
      itemsSubtotalCents: subtotal,
    });
  }

  // Checkout / Criação de Pedido
  if (path === '/orders' && method === 'POST') {
    const body = await parseBody(req);
    const refusal = paymentRefusal(body);
    if (refusal) return sendJson(res, ...refusal);
    if (cart.items.some((i) => i.variant.stockQuantity < i.quantity)) {
      return sendJson(res, 409, { statusCode: 409, error: 'Conflict', message: 'Insufficient stock' });
    }
    const orderId = `ord-${Date.now().toString().slice(-6)}`;
    const subtotal = cart.itemsSubtotalCents || 14990;
    const shipping = body.quotedShippingCents || 1990;
    const total = subtotal + shipping;

    const newOrder = {
      id: orderId,
      status: 'CREATED',
      totalCents: total,
      itemsSubtotalCents: subtotal,
      shippingCents: shipping,
      shippingOptionCode: body.shippingOptionCode || 'padrao-sudeste',
      shippingCarrier: 'Correios',
      shippingEtaDays: 5,
      paymentMethod: body.paymentMethod,
      paymentUrl: null,
      pixPayload: null,
      pixQrCode: null,
      shippingLine1: body.shippingAddress?.street ? `${body.shippingAddress.street}, ${body.shippingAddress.number || ''}` : 'Rua Aurora, 148',
      shippingLine2: body.shippingAddress?.complement || null,
      shippingCity: body.shippingAddress?.city || 'São Paulo',
      shippingState: body.shippingAddress?.state || 'SP',
      shippingPostalCode: body.shippingAddress?.postalCode || '01310-200',
      shippingMethodName: 'Entrega padrão',
      shippingMethodCode: body.shippingOptionCode || 'padrao-sudeste',
      buyerName: 'Marina Duarte',
      buyerEmail: 'cliente@avesso.test',
      paidAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      refundedAt: null,
      shippingAddress: body.shippingAddress || {
        street: 'Rua Aurora',
        number: '148',
        complement: 'Apto 42',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
        postalCode: '01310-200',
      },
      buyer: {
        id: 'user-cust',
        name: 'Marina Duarte',
        email: 'cliente@avesso.test',
      },
      items: cart.items.length > 0 ? cart.items.map((item) => ({
        productId: item.product.id,
        variantId: item.variantId,
        productName: item.product.name,
        variantLabel: item.variant.label,
        unitPriceCents: item.priceCents,
        quantity: item.quantity,
      })) : [
        {
          productId: 'prod-camiseta-basica',
          variantId: 'var-m',
          productName: 'Camiseta Básica',
          variantLabel: 'M',
          unitPriceCents: 14990,
          quantity: 1,
        },
      ],
      createdAt: new Date().toISOString(),
    };

    const payment = payments.gatewayUp ? openPayment(newOrder, body.paymentMethod) : null;
    orders.unshift(newOrder);
    // Limpa a sacola após pedido realizado
    cart.items = [];
    updateCartTotals();

    return sendJson(res, 201, { ...newOrder, payment });
  }

  // Detalhes do Pedido
  if (path.startsWith('/orders/') && method === 'GET') {
    const orderId = path.replace('/orders/', '');
    const found = [...orders, shippedOrder].find((o) => o.id === orderId);
    if (!found) {
      return sendJson(res, 404, { code: 'ORDER_NOT_FOUND', message: 'Pedido não encontrado' });
    }
    return sendJson(res, 200, found);
  }

  // Listagem de Pedidos (Admin)
  if (path === '/orders' && method === 'GET') {
    const statusCounts = {
      all: orders.length,
      CREATED: orders.filter((o) => o.status === 'CREATED').length,
      PAID: orders.filter((o) => o.status === 'PAID').length,
      SHIPPED: orders.filter((o) => o.status === 'SHIPPED').length,
      DELIVERED: orders.filter((o) => o.status === 'DELIVERED').length,
      CANCELLED: orders.filter((o) => o.status === 'CANCELLED').length,
      REFUNDED: orders.filter((o) => o.status === 'REFUNDED').length,
    };

    return sendJson(res, 200, {
      items: orders,
      total: orders.length,
      page: 1,
      perPage: 20,
      statusCounts,
    });
  }

  // Cotação de frete para pedido existente (Admin)
  if (path.startsWith('/orders/') && path.endsWith('/shipping-quotes') && method === 'GET') {
    return sendJson(res, 200, [
      {
        code: 'melhorenvio.1',
        label: 'PAC — Correios',
        priceCents: 1990,
        estimatedDays: 5,
        carrier: 'Correios',
      },
      {
        code: 'melhorenvio.2',
        label: 'SEDEX — Correios',
        priceCents: 3490,
        estimatedDays: 2,
        carrier: 'Correios',
      },
    ]);
  }

  // Compra de etiqueta de envio (Admin)
  if (path.startsWith('/orders/') && path.endsWith('/label') && method === 'POST') {
    const parts = path.split('/');
    const orderId = parts[2];
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) {
      return sendJson(res, 404, { message: 'Pedido não encontrado' });
    }
    ord.status = 'SHIPPED';
    ord.shippedAt = new Date().toISOString();
    ord.trackingCode = 'BR987654321ME';
    ord.labelUrl = 'https://sandbox.melhorenvio.com.br/labels/mock-label.pdf';
    ord.labelPurchasedAt = new Date().toISOString();
    return sendJson(res, 200, ord);
  }

  // Pagar de novo um pedido que ainda espera pagamento
  if (path.startsWith('/orders/') && path.endsWith('/pay') && method === 'POST') {
    const body = await parseBody(req);
    const ord = orders.find((o) => o.id === path.split('/')[2]);
    if (!ord) return sendJson(res, 404, { statusCode: 404, error: 'Not Found', message: 'Order not found' });
    return sendJson(res, ...payOrder(ord, body));
  }

  // Transições de Pedido (Admin: mark-paid, ship, deliver, cancel, refund)
  if (path.startsWith('/orders/') && method === 'POST' && path.split('/').length === 4) {
    const parts = path.split('/');
    const orderId = parts[2];
    const verb = parts[3];
    const body = await parseBody(req);
    const ord = orders.find((o) => o.id === orderId);

    if (!ord) {
      return sendJson(res, 404, { message: 'Pedido não encontrado' });
    }

    if (verb === 'cancel' && ord.status !== 'CREATED') {
      return sendJson(res, 409, { statusCode: 409, error: 'Conflict', message: 'Only CREATED orders can be cancelled' });
    }
    if (verb === 'cancel' && sessions.has(ord.id) && payments.session === 'paid') {
      return sendJson(res, 409, { statusCode: 409, error: 'Conflict', code: 'PAYMENT_AWAITING_CONFIRMATION', message: 'Already paid at the provider' });
    }

    if (verb === 'mark-paid') {
      ord.status = 'PAID';
      ord.paidAt = new Date().toISOString();
      ord.blingOrderId = 'bling-999001';
      ord.blingExportedAt = new Date().toISOString();
    } else if (verb === 'ship') {
      ord.status = 'SHIPPED';
      ord.shippedAt = new Date().toISOString();
      ord.trackingCode = body.trackingCode || 'BR123456789XP';
      ord.shippingTrackingCode = body.trackingCode || 'BR123456789XP';
    } else if (verb === 'deliver') {
      ord.status = 'DELIVERED';
      ord.deliveredAt = new Date().toISOString();
    } else if (verb === 'cancel') {
      ord.status = 'CANCELLED';
      ord.cancelledAt = new Date().toISOString();
    } else if (verb === 'refund') {
      ord.status = 'REFUNDED';
      ord.refundedAt = new Date().toISOString();
    }

    return sendJson(res, 200, ord);
  }

  // --- Integrações Multi-Tenant & Marketplaces (Sessão 10 & 11) ---
  if (path === '/integrations' && method === 'GET') {
    return sendJson(res, 200, {
      integrations: [
        {
          provider: 'MERCADO_LIVRE',
          connected: globalThis.__meliConnected ?? false,
          status: globalThis.__meliConnected ? 'ACTIVE' : 'DISCONNECTED',
          expiresAt: '2026-10-06T20:00:00.000Z',
          metadata: { nickname: 'LOJA_OFICIAL_ML', userId: 123456 },
        },
        {
          provider: 'SHOPEE',
          connected: globalThis.__shopeeConnected ?? false,
          status: globalThis.__shopeeConnected ? 'ACTIVE' : 'DISCONNECTED',
          expiresAt: '2026-10-06T22:00:00.000Z',
          metadata: { shopName: 'Loja Oficial Shopee', shopId: 654321 },
        },
        {
          provider: 'AMAZON',
          connected: globalThis.__amazonConnected ?? false,
          status: globalThis.__amazonConnected ? 'ACTIVE' : 'DISCONNECTED',
          expiresAt: '2026-10-07T22:00:00.000Z',
          metadata: {
            sellingPartnerId: 'A21TJRUUN4KGV',
            marketplaceId: 'A2Q3Y263D00KWC',
            dppCompliant: true,
          },
        },
      ],
    });
  }

  if (path === '/integrations/mercadolivre/auth-url' && method === 'GET') {
    globalThis.__meliConnected = true;
    return sendJson(res, 200, {
      url: 'http://localhost:5173/admin/integracoes?connected=true',
    });
  }

  if (path === '/integrations/mercadolivre/callback' && method === 'POST') {
    globalThis.__meliConnected = true;
    return sendJson(res, 200, {
      provider: 'MERCADO_LIVRE',
      connected: true,
      status: 'ACTIVE',
      expiresAt: '2026-10-06T20:00:00.000Z',
      metadata: { nickname: 'LOJA_OFICIAL_ML' },
    });
  }

  if (path === '/integrations/mercadolivre/disconnect' && method === 'POST') {
    globalThis.__meliConnected = false;
    return sendJson(res, 200, { disconnected: true });
  }

  if (path === '/integrations/mercadolivre/sync' && method === 'POST') {
    return sendJson(res, 200, { syncedProducts: 1, totalVariants: 4 });
  }

  if (path === '/integrations/mercadolivre/webhook' && method === 'POST') {
    return sendJson(res, 200, { received: true, action: 'order_imported_successfully' });
  }

  if (path === '/integrations/shopee/auth-url' && method === 'GET') {
    globalThis.__shopeeConnected = true;
    return sendJson(res, 200, {
      url: 'http://localhost:5173/admin/integracoes?connected=shopee',
    });
  }

  if (path === '/integrations/shopee/callback' && method === 'POST') {
    globalThis.__shopeeConnected = true;
    return sendJson(res, 200, {
      provider: 'SHOPEE',
      connected: true,
      status: 'ACTIVE',
      expiresAt: '2026-10-06T22:00:00.000Z',
      metadata: { shopName: 'Loja Oficial Shopee', shopId: 654321 },
    });
  }

  if (path === '/integrations/shopee/disconnect' && method === 'POST') {
    globalThis.__shopeeConnected = false;
    return sendJson(res, 200, { disconnected: true });
  }

  if (path === '/integrations/shopee/sync' && method === 'POST') {
    return sendJson(res, 200, { syncedProducts: 1, totalVariants: 4 });
  }

  if (path === '/integrations/shopee/webhook' && method === 'POST') {
    return sendJson(res, 200, { received: true, action: 'order_imported_successfully' });
  }

  // --- Amazon SP-API ---
  if (path === '/integrations/amazon/auth-url' && method === 'GET') {
    globalThis.__amazonConnected = true;
    return sendJson(res, 200, {
      url: 'http://localhost:5173/admin/integracoes?connected=amazon',
    });
  }

  if (path === '/integrations/amazon/callback' && method === 'POST') {
    globalThis.__amazonConnected = true;
    return sendJson(res, 200, {
      provider: 'AMAZON',
      connected: true,
      status: 'ACTIVE',
      expiresAt: '2026-10-07T22:00:00.000Z',
      metadata: {
        sellingPartnerId: 'A21TJRUUN4KGV',
        marketplaceId: 'A2Q3Y263D00KWC',
        dppCompliant: true,
      },
    });
  }

  if (path === '/integrations/amazon/disconnect' && method === 'POST') {
    globalThis.__amazonConnected = false;
    return sendJson(res, 200, { disconnected: true });
  }

  if (path === '/integrations/amazon/sync' && method === 'POST') {
    return sendJson(res, 200, { syncedProducts: 2, totalVariants: 6 });
  }

  if (path === '/integrations/amazon/notifications' && method === 'POST') {
    return sendJson(res, 200, { received: true, action: 'order_imported_successfully' });
  }

  // --- Relatórios ---
  if (path.startsWith('/reports/') && method === 'GET') {
    if (!may(req, 'reports.read')) {
      return sendJson(res, 403, { statusCode: 403, message: 'Forbidden' });
    }
    return sendJson(res, 200, report(path, parsedUrl.searchParams));
  }

  // Rota padrão 404
  return sendJson(res, 404, { code: 'NOT_FOUND', message: `Rota mock não implementada: ${method} ${path}` });
});

server.listen(PORT, () => {
  console.log(`[mock-backend] Executando na porta ${PORT}`);
});
