import { Suspense } from "react";
import VerifyClient from "./VerifyClient";

export const metadata = {
  title: "Verificar documento | Letícia Cunha",
  description: "Confirme a autenticidade de um documento assinado eletronicamente na plataforma de Letícia Cunha."
};

export default function VerificarPage() {
  return (
    <Suspense>
      <VerifyClient />
    </Suspense>
  );
}
