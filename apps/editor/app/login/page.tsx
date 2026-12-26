import LoginForm from "../../components/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <section className="login-card">
      <h1>Sign in</h1>
      <LoginForm />
    </section>
  );
}
