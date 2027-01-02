import { PlainHeader } from "@/components/plain-header";

/** No navigation: this screen has one job. */
export function CheckoutHeader() {
  return (
    <PlainHeader>
      <p className="type-meta text-muted">
        <span className="max-sm:hidden">Checkout · </span>conexão segura
      </p>
    </PlainHeader>
  );
}
