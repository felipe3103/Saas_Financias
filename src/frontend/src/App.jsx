import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "./lib/api";

const storageKey = "financia.token";
const organizationRoles = ["Owner", "Admin", "Member"];
const financialEntryTypes = ["Income", "Expense"];
const portfolioApiBase = "/api/portfolios";
const financialEntryTypeMap = {
  Income: 1,
  Expense: 2
};

const initialLoginForm = {
  email: "",
  password: ""
};

const initialRegisterForm = {
  fullName: "",
  email: "",
  password: "",
  portfolioName: ""
};

const initialCreateOrganizationForm = {
  name: "",
  description: ""
};

const initialEditOrganizationForm = {
  name: "",
  description: ""
};

const initialMemberForm = {
  email: "",
  role: "Member"
};

const emptyFormErrors = {};

const createInitialEntryForm = () => ({
  description: "",
  category: "",
  type: "Expense",
  amount: "",
  counterparty: "",
  notes: "",
  occurredOnUtc: todayString()
});

const screenMeta = {
  dashboard: {
    eyebrow: "Financeiro",
    title: "Dashboard financeiro",
    description: "Receitas, despesas, fluxo de caixa e leitura executiva da carteira atual."
  },
  portfolios: {
    eyebrow: "Carteiras",
    title: "Carteiras e empresas",
    description: "Organize as operacoes financeiras por carteira, empresa ou unidade."
  },
  entries: {
    eyebrow: "Lancamentos",
    title: "Receitas e despesas",
    description: "Registre entradas, saídas e acompanhe cada movimento de dinheiro."
  },
  team: {
    eyebrow: "Equipe",
    title: "Controle de acesso",
    description: "Distribua papeis e mantenha a operacao financeira segura."
  },
  platform: {
    eyebrow: "Administracao",
    title: "Panorama da plataforma",
    description: "Acompanhe a base inteira de usuarios, carteiras e acessos."
  }
};

const navigationItems = [
  { id: "dashboard", label: "Dashboard", caption: "Caixa e resultado" },
  { id: "portfolios", label: "Carteiras", caption: "Empresas e operacoes" },
  { id: "entries", label: "Lancamentos", caption: "Receitas e despesas" },
  { id: "team", label: "Equipe", caption: "Permissoes" },
  { id: "platform", label: "Administracao", caption: "Visao global", adminOnly: true }
];

const trendRangeOptions = [
  { value: 1, label: "1m" },
  { value: 3, label: "3m" },
  { value: 6, label: "6m" },
  { value: 12, label: "12m" }
];
const createTrendVisibility = () => ({
  income: true,
  expense: true,
  net: true,
  projection: true
});

function App() {
  const [token, setToken] = useState(() => window.localStorage.getItem(storageKey) ?? "");
  const [screen, setScreen] = useState(() => normalizeScreen(window.location.hash));
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(null);
  const [members, setMembers] = useState([]);
  const [memberRoleDrafts, setMemberRoleDrafts] = useState({});
  const [financialEntries, setFinancialEntries] = useState([]);
  const [financialOverview, setFinancialOverview] = useState(emptyFinancialOverview());
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [entryForm, setEntryForm] = useState(createInitialEntryForm);
  const [adminOverview, setAdminOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [notice, setNotice] = useState({
    tone: "neutral",
    text: ""
  });
  const [loadingSession, setLoadingSession] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [loginForm, setLoginForm] = useState(initialLoginForm);
  const [registerForm, setRegisterForm] = useState(initialRegisterForm);
  const [loginErrors, setLoginErrors] = useState(emptyFormErrors);
  const [registerErrors, setRegisterErrors] = useState(emptyFormErrors);
  const [createOrganizationForm, setCreateOrganizationForm] = useState(initialCreateOrganizationForm);
  const [createOrganizationErrors, setCreateOrganizationErrors] = useState(emptyFormErrors);
  const [editOrganizationForm, setEditOrganizationForm] = useState(initialEditOrganizationForm);
  const [editOrganizationErrors, setEditOrganizationErrors] = useState(emptyFormErrors);
  const [memberForm, setMemberForm] = useState(initialMemberForm);
  const [memberErrors, setMemberErrors] = useState(emptyFormErrors);
  const [entryErrors, setEntryErrors] = useState(emptyFormErrors);

  const selectedOrganization = useMemo(
    () => organizations.find((organization) => organization.id === selectedOrganizationId) ?? null,
    [organizations, selectedOrganizationId]
  );

  const visibleNavigation = navigationItems.filter(
    (item) => !item.adminOnly || user?.isPlatformAdmin
  );

  const totalPortfolioMembers = useMemo(
    () =>
      organizations.reduce(
        (accumulator, organization) => accumulator + organization.membersCount,
        0
      ),
    [organizations]
  );

  useEffect(() => {
    const onHashChange = () => {
      setScreen(normalizeScreen(window.location.hash, user?.isPlatformAdmin));
    };

    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [user?.isPlatformAdmin]);

  useEffect(() => {
    if (!token) {
      resetSessionState();
      return;
    }

    void loadSession(token, selectedOrganizationId);
  }, [token]);

  useEffect(() => {
    const nextScreen = normalizeScreen(window.location.hash, user?.isPlatformAdmin);

    if (nextScreen !== screen) {
      setScreen(nextScreen);
    }
  }, [user?.isPlatformAdmin]);

  useEffect(() => {
    if (!selectedOrganization) {
      setEditOrganizationForm(initialEditOrganizationForm);
      setEditOrganizationErrors(emptyFormErrors);
      return;
    }

    setEditOrganizationForm({
      name: selectedOrganization.name,
      description: selectedOrganization.description ?? ""
    });
    setEditOrganizationErrors(emptyFormErrors);
  }, [selectedOrganization]);

  useEffect(() => {
    if (!token || !selectedOrganizationId) {
      setMembers([]);
      setMemberRoleDrafts({});
      setFinancialEntries([]);
      setFinancialOverview(emptyFinancialOverview());
      setEntryForm(createInitialEntryForm());
      setEntryErrors(emptyFormErrors);
      setMemberErrors(emptyFormErrors);
      setEditingEntryId(null);
      return;
    }

    setMemberErrors(emptyFormErrors);
    setEntryErrors(emptyFormErrors);

    void Promise.all([
      loadMembers(selectedOrganizationId, token),
      loadFinancialData(selectedOrganizationId, token)
    ]);
  }, [selectedOrganizationId, token]);

  function resetSessionState() {
    setUser(null);
    setOrganizations([]);
    setSelectedOrganizationId(null);
    setMembers([]);
    setMemberRoleDrafts({});
    setFinancialEntries([]);
    setFinancialOverview(emptyFinancialOverview());
    setEditingEntryId(null);
    setEntryForm(createInitialEntryForm());
    setAdminOverview(null);
    setUsers([]);
    setCreateOrganizationForm(initialCreateOrganizationForm);
    setEditOrganizationForm(initialEditOrganizationForm);
    setMemberForm(initialMemberForm);
    setLoginErrors(emptyFormErrors);
    setRegisterErrors(emptyFormErrors);
    setCreateOrganizationErrors(emptyFormErrors);
    setEditOrganizationErrors(emptyFormErrors);
    setMemberErrors(emptyFormErrors);
    setEntryErrors(emptyFormErrors);
  }

  function updateLoginField(field, value) {
    setLoginForm((current) => ({ ...current, [field]: value }));
    setLoginErrors((current) => removeFieldError(current, field));
  }

  function updateRegisterField(field, value) {
    setRegisterForm((current) => ({ ...current, [field]: value }));
    setRegisterErrors((current) => removeFieldError(current, field));
  }

  function updateCreateOrganizationField(field, value) {
    setCreateOrganizationForm((current) => ({ ...current, [field]: value }));
    setCreateOrganizationErrors((current) => removeFieldError(current, field));
  }

  function updateEditOrganizationField(field, value) {
    setEditOrganizationForm((current) => ({ ...current, [field]: value }));
    setEditOrganizationErrors((current) => removeFieldError(current, field));
  }

  function updateMemberField(field, value) {
    setMemberForm((current) => ({ ...current, [field]: value }));
    setMemberErrors((current) => removeFieldError(current, field));
  }

  function updateEntryField(field, value) {
    setEntryForm((current) => ({ ...current, [field]: value }));
    setEntryErrors((current) => removeFieldError(current, field));
  }

  function logout() {
    window.localStorage.removeItem(storageKey);
    setToken("");
    resetSessionState();
    navigateTo("dashboard");
    setNotice({
      tone: "neutral",
      text: "Sessao encerrada. Voce pode voltar ao painel quando quiser."
    });
  }

  function navigateTo(nextScreen) {
    const normalized = normalizeScreen(nextScreen, user?.isPlatformAdmin);
    window.location.hash = normalized;
    setScreen(normalized);
  }

  async function loadSession(activeToken, preferredOrganizationId = null) {
    setLoadingSession(true);

    try {
      const me = await apiRequest("/api/auth/me", { token: activeToken });
      const organizationList = await apiRequest(portfolioApiBase, { token: activeToken });

      setUser(me);
      setOrganizations(organizationList);

      const fallbackOrganization =
        organizationList.find((organization) => organization.id === preferredOrganizationId) ??
        organizationList[0] ??
        null;

      setSelectedOrganizationId(fallbackOrganization?.id ?? null);

      if (me.isPlatformAdmin) {
        const [overview, platformUsers] = await Promise.all([
          apiRequest("/api/admin/overview", { token: activeToken }),
          apiRequest("/api/admin/users", { token: activeToken })
        ]);

        setAdminOverview(overview);
        setUsers(platformUsers);
      } else {
        setAdminOverview(null);
        setUsers([]);
      }
    } catch (error) {
      if (error.kind === "network") {
        setNotice({ tone: "danger", text: error.message });
        return;
      }

      window.localStorage.removeItem(storageKey);
      setToken("");
      resetSessionState();
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setLoadingSession(false);
    }
  }

  async function loadMembers(organizationId, activeToken) {
    try {
      const organizationMembers = await apiRequest(`${portfolioApiBase}/${organizationId}/members`, {
        token: activeToken
      });

      setMembers(organizationMembers);
      setMemberRoleDrafts(
        Object.fromEntries(organizationMembers.map((member) => [member.id, member.role]))
      );
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    }
  }

  async function loadFinancialData(organizationId, activeToken) {
    try {
      const [overview, entries] = await Promise.all([
        apiRequest(`${portfolioApiBase}/${organizationId}/entries/overview`, {
          token: activeToken
        }),
        apiRequest(`${portfolioApiBase}/${organizationId}/entries`, {
          token: activeToken
        })
      ]);

      setFinancialOverview(overview);
      setFinancialEntries(entries);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    const validationErrors = validateRegisterForm(registerForm);

    setRegisterErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    setBusyKey("register");
    setNotice({ tone: "neutral", text: "Criando sua conta..." });

    try {
      const response = await apiRequest("/api/auth/register", {
        method: "POST",
        body: registerForm
      });

      window.localStorage.setItem(storageKey, response.token);
      setToken(response.token);
      setRegisterForm(initialRegisterForm);
      setRegisterErrors(emptyFormErrors);
      navigateTo("dashboard");
      setNotice({ tone: "success", text: "Conta criada com sucesso." });
    } catch (error) {
      setRegisterErrors(mapRegisterErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    const validationErrors = validateLoginForm(loginForm);

    setLoginErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    setBusyKey("login");
    setNotice({ tone: "neutral", text: "Entrando no painel..." });

    try {
      const response = await apiRequest("/api/auth/login", {
        method: "POST",
        body: loginForm
      });

      window.localStorage.setItem(storageKey, response.token);
      setToken(response.token);
      setLoginForm(initialLoginForm);
      setLoginErrors(emptyFormErrors);
      navigateTo("dashboard");
      setNotice({ tone: "success", text: "Bem-vindo de volta." });
    } catch (error) {
      setLoginErrors(mapLoginErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleCreateOrganization(event) {
    event.preventDefault();
    const validationErrors = validateOrganizationForm(createOrganizationForm);

    setCreateOrganizationErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    setBusyKey("create-organization");
    setNotice({ tone: "neutral", text: "Criando carteira..." });

    try {
      const createdOrganization = await apiRequest(portfolioApiBase, {
        method: "POST",
        token,
        body: createOrganizationForm
      });

      setCreateOrganizationForm(initialCreateOrganizationForm);
      setCreateOrganizationErrors(emptyFormErrors);
      await loadSession(token, createdOrganization.id);
      navigateTo("portfolios");
      setNotice({ tone: "success", text: "Carteira criada." });
    } catch (error) {
      setCreateOrganizationErrors(mapOrganizationErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleUpdateOrganization(event) {
    event.preventDefault();

    if (!selectedOrganization) {
      return;
    }

    const validationErrors = validateOrganizationForm(editOrganizationForm);

    setEditOrganizationErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    setBusyKey("update-organization");
    setNotice({ tone: "neutral", text: "Salvando alteracoes..." });

    try {
      const updatedOrganization = await apiRequest(
          `${portfolioApiBase}/${selectedOrganization.id}`,
          {
            method: "PUT",
            token,
          body: editOrganizationForm
        }
      );

      await loadSession(token, updatedOrganization.id);
      setEditOrganizationErrors(emptyFormErrors);
      setNotice({ tone: "success", text: "Carteira atualizada." });
    } catch (error) {
      setEditOrganizationErrors(mapOrganizationErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleDeleteOrganization() {
    if (!selectedOrganization) {
      return;
    }

    const confirmed = window.confirm(
      `Deseja excluir a carteira "${selectedOrganization.name}"?`
    );

    if (!confirmed) {
      return;
    }

    setBusyKey("delete-organization");
    setNotice({ tone: "neutral", text: "Excluindo carteira..." });

    try {
      await apiRequest(`${portfolioApiBase}/${selectedOrganization.id}`, {
        method: "DELETE",
        token
      });

      await loadSession(token);
      navigateTo("portfolios");
      setNotice({ tone: "success", text: "Carteira removida." });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleAddMember(event) {
    event.preventDefault();

    if (!selectedOrganization) {
      return;
    }

    const validationErrors = validateMemberForm(memberForm);

    setMemberErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    setBusyKey("add-member");
    setNotice({ tone: "neutral", text: "Adicionando membro..." });

    try {
      await apiRequest(`${portfolioApiBase}/${selectedOrganization.id}/members`, {
        method: "POST",
        token,
        body: memberForm
      });

      setMemberForm(initialMemberForm);
      setMemberErrors(emptyFormErrors);
      await Promise.all([
        loadMembers(selectedOrganization.id, token),
        loadSession(token, selectedOrganization.id)
      ]);
      navigateTo("team");
      setNotice({ tone: "success", text: "Membro adicionado." });
    } catch (error) {
      setMemberErrors(mapMemberErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleSaveMemberRole(memberId) {
    if (!selectedOrganization) {
      return;
    }

    setBusyKey(`member-role-${memberId}`);
    setNotice({ tone: "neutral", text: "Atualizando permissao..." });

    try {
      await apiRequest(`${portfolioApiBase}/${selectedOrganization.id}/members/${memberId}`, {
        method: "PUT",
        token,
        body: { role: memberRoleDrafts[memberId] ?? "Member" }
      });

      await Promise.all([
        loadMembers(selectedOrganization.id, token),
        loadSession(token, selectedOrganization.id)
      ]);
      setNotice({ tone: "success", text: "Permissao atualizada." });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleRemoveMember(member) {
    if (!selectedOrganization) {
      return;
    }

    const confirmed = window.confirm(
      member.isCurrentUser
        ? "Deseja sair desta carteira?"
        : `Deseja remover ${member.fullName} desta carteira?`
    );

    if (!confirmed) {
      return;
    }

    setBusyKey(`remove-member-${member.id}`);
    setNotice({ tone: "neutral", text: "Removendo membro..." });

    try {
      await apiRequest(`${portfolioApiBase}/${selectedOrganization.id}/members/${member.id}`, {
        method: "DELETE",
        token
      });

      await Promise.all([
        loadMembers(selectedOrganization.id, token),
        loadSession(token, selectedOrganization.id)
      ]);
      setNotice({ tone: "success", text: "Membro removido." });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  function startEditEntry(entry) {
    setEditingEntryId(entry.id);
    setEntryErrors(emptyFormErrors);
    setEntryForm({
      description: entry.description,
      category: entry.category,
      type: normalizeFinancialEntryType(entry.type),
      amount: String(entry.amount),
      counterparty: entry.counterparty ?? "",
      notes: entry.notes ?? "",
      occurredOnUtc: toDateInput(entry.occurredOnUtc)
    });
    navigateTo("entries");
  }

  function resetEntryEditor() {
    setEditingEntryId(null);
    setEntryForm(createInitialEntryForm());
    setEntryErrors(emptyFormErrors);
  }

  async function handleSaveEntry(event) {
    event.preventDefault();

    if (!selectedOrganization) {
      return;
    }

    const validationErrors = validateEntryForm(entryForm);

    setEntryErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setNotice({ tone: "danger", text: "Revise os campos destacados para continuar." });
      return;
    }

    const payload = {
      ...entryForm,
      type: toApiFinancialEntryType(entryForm.type),
      amount: Number(entryForm.amount),
      occurredOnUtc: toUtcDate(entryForm.occurredOnUtc)
    };

    const actionKey = editingEntryId ? "update-entry" : "create-entry";
    setBusyKey(actionKey);
    setNotice({
      tone: "neutral",
      text: editingEntryId ? "Atualizando lancamento..." : "Criando lancamento..."
    });

    try {
      if (editingEntryId) {
        await apiRequest(
          `${portfolioApiBase}/${selectedOrganization.id}/entries/${editingEntryId}`,
          {
            method: "PUT",
            token,
            body: payload
          }
        );
      } else {
        await apiRequest(`${portfolioApiBase}/${selectedOrganization.id}/entries`, {
          method: "POST",
          token,
          body: payload
        });
      }

      resetEntryEditor();
      await loadFinancialData(selectedOrganization.id, token);
      navigateTo("entries");
      setNotice({
        tone: "success",
        text: editingEntryId ? "Lancamento atualizado." : "Lancamento criado."
      });
    } catch (error) {
      setEntryErrors(mapEntryErrors(error));
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  async function handleDeleteEntry(entry) {
    if (!selectedOrganization) {
      return;
    }

    const confirmed = window.confirm(`Deseja excluir o lancamento "${entry.description}"?`);

    if (!confirmed) {
      return;
    }

    setBusyKey(`delete-entry-${entry.id}`);
    setNotice({ tone: "neutral", text: "Excluindo lancamento..." });

    try {
      await apiRequest(
        `${portfolioApiBase}/${selectedOrganization.id}/entries/${entry.id}`,
        {
          method: "DELETE",
          token
        }
      );

      if (editingEntryId === entry.id) {
        resetEntryEditor();
      }

      await loadFinancialData(selectedOrganization.id, token);
      setNotice({ tone: "success", text: "Lancamento removido." });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusyKey("");
    }
  }

  const currentScreenMeta = screenMeta[screen];

  if (!token) {
    return (
      <div className="page-shell">
        <AuthExperience
          busyKey={busyKey}
          loginErrors={loginErrors}
          loginForm={loginForm}
          notice={notice}
          onLogin={handleLogin}
          onRegister={handleRegister}
          registerErrors={registerErrors}
          registerForm={registerForm}
          updateLoginField={updateLoginField}
          updateRegisterField={updateRegisterField}
        />
      </div>
    );
  }

  return (
    <div className="page-shell app-shell">
      <aside className="sidebar-shell">
        <div className="brand-card">
          <span className="eyebrow">Financia</span>
          <h1>Painel financeiro</h1>
          <p>Controle de caixa, carteiras, equipe e operacao financeira em um unico lugar.</p>
        </div>

        <nav className="sidebar-nav">
          {visibleNavigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${screen === item.id ? "is-active" : ""}`}
              onClick={() => navigateTo(item.id)}
            >
              <strong>{item.label}</strong>
              <span>{item.caption}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-card">
          <span className="eyebrow">Carteira ativa</span>
          <strong>{selectedOrganization?.name ?? "Sem carteira"}</strong>
          <p>{selectedOrganization?.description ?? "Escolha uma carteira para operar os lancamentos."}</p>
        </div>

        <div className="sidebar-card">
          <span className="eyebrow">Conta</span>
          <strong>{user?.fullName}</strong>
          <p>{user?.isPlatformAdmin ? "Administrador da plataforma" : "Operador financeiro"}</p>
          <button className="sidebar-session-button" onClick={logout}>
            Encerrar sessao
          </button>
        </div>
      </aside>

      <section className="content-shell">
        <header className="topbar-shell">
          <div>
            <span className="eyebrow">{currentScreenMeta.eyebrow}</span>
            <h2>{currentScreenMeta.title}</h2>
            <p>{currentScreenMeta.description}</p>
          </div>

          <div className="topbar-pills">
            <span className="status-chip is-muted">
              {selectedOrganization?.name ?? "Escolha uma carteira"}
            </span>
            <span className="status-chip is-muted">
              {loadingSession ? "Sincronizando..." : `${organizations.length} carteiras`}
            </span>
            <span className="status-chip is-muted">
              {financialEntries.length} lancamentos
            </span>
          </div>
        </header>

        {notice.text && <p className={`notice-banner notice-${notice.tone}`}>{notice.text}</p>}

        {screen === "dashboard" && (
          <DashboardScreen
            adminOverview={adminOverview}
            financialEntries={financialEntries}
            financialOverview={financialOverview}
            navigateTo={navigateTo}
            organizations={organizations}
            selectedOrganization={selectedOrganization}
            totalPortfolioMembers={totalPortfolioMembers}
            user={user}
          />
        )}

        {screen === "portfolios" && (
          <PortfoliosScreen
            busyKey={busyKey}
            createOrganizationForm={createOrganizationForm}
            createOrganizationErrors={createOrganizationErrors}
            editOrganizationForm={editOrganizationForm}
            editOrganizationErrors={editOrganizationErrors}
            handleCreateOrganization={handleCreateOrganization}
            handleDeleteOrganization={handleDeleteOrganization}
            handleUpdateOrganization={handleUpdateOrganization}
            organizations={organizations}
            selectedOrganization={selectedOrganization}
            selectedOrganizationId={selectedOrganizationId}
            updateCreateOrganizationField={updateCreateOrganizationField}
            updateEditOrganizationField={updateEditOrganizationField}
            setSelectedOrganizationId={setSelectedOrganizationId}
          />
        )}

        {screen === "entries" && (
          <EntriesScreen
            busyKey={busyKey}
            editingEntryId={editingEntryId}
            entryErrors={entryErrors}
            entryForm={entryForm}
            financialEntries={financialEntries}
            financialOverview={financialOverview}
            financialEntryTypes={financialEntryTypes}
            handleDeleteEntry={handleDeleteEntry}
            handleSaveEntry={handleSaveEntry}
            resetEntryEditor={resetEntryEditor}
            selectedOrganization={selectedOrganization}
            startEditEntry={startEditEntry}
            updateEntryField={updateEntryField}
          />
        )}

        {screen === "team" && (
          <TeamScreen
            busyKey={busyKey}
            handleAddMember={handleAddMember}
            handleRemoveMember={handleRemoveMember}
            handleSaveMemberRole={handleSaveMemberRole}
            memberForm={memberForm}
            memberErrors={memberErrors}
            memberRoleDrafts={memberRoleDrafts}
            members={members}
            navigateTo={navigateTo}
            organizationRoles={organizationRoles}
            selectedOrganization={selectedOrganization}
            updateMemberField={updateMemberField}
            setMemberRoleDrafts={setMemberRoleDrafts}
          />
        )}

        {screen === "platform" && user?.isPlatformAdmin && (
          <PlatformScreen adminOverview={adminOverview} users={users} />
        )}
      </section>
    </div>
  );
}

function AuthExperience({
  busyKey,
  loginErrors,
  loginForm,
  notice,
  onLogin,
  onRegister,
  registerErrors,
  registerForm,
  updateLoginField,
  updateRegisterField
}) {
  return (
    <section className="auth-shell">
      <article className="auth-hero">
        <div className="auth-hero-copy">
          <span className="eyebrow">Financia</span>
          <h1>Controle financeiro para operacoes que precisam enxergar o caixa com clareza.</h1>
          <p>
            Receitas, despesas, carteiras e acessos em um painel limpo para a rotina
            do time financeiro.
          </p>
        </div>

        <div className="hero-badges">
          <span className="hero-pill">Fluxo de caixa</span>
          <span className="hero-pill">Multicarteira</span>
          <span className="hero-pill">Permissoes por equipe</span>
        </div>

        <section className="hero-showcase">
          <div className="hero-showcase-header">
            <span className="eyebrow">Visao operacional</span>
            <strong>Tudo centralizado para acompanhar o que entrou, o que saiu e quem pode agir.</strong>
          </div>

          <div className="hero-feature-grid">
            <article className="hero-feature-card">
              <span>Carteiras por operacao</span>
              <p>Separe empresas, unidades e frentes sem misturar contexto.</p>
            </article>

            <article className="hero-feature-card">
              <span>Lancamentos em dia</span>
              <p>Registre entradas e saidas com historico claro e leitura rapida.</p>
            </article>

            <article className="hero-feature-card">
              <span>Acessos sob controle</span>
              <p>Owners, admins e membros no mesmo fluxo, com permissao definida.</p>
            </article>
          </div>
        </section>
      </article>

      <div className="auth-column">
        {notice.text && <p className={`notice-banner notice-${notice.tone} auth-notice`}>{notice.text}</p>}

        <form className="panel" onSubmit={onRegister} noValidate>
          <div className="panel-header">
            <span className="eyebrow">Comecar</span>
            <h2>Criar sua conta</h2>
          </div>

          <label>
            Nome completo
            <input
              className={registerErrors.fullName ? "input-error" : ""}
              value={registerForm.fullName}
              onChange={(event) => updateRegisterField("fullName", event.target.value)}
              placeholder="Nome"
              aria-invalid={Boolean(registerErrors.fullName)}
              required
            />
            {registerErrors.fullName && <span className="field-error">{registerErrors.fullName}</span>}
          </label>

          <label>
            Email
            <input
              type="email"
              className={registerErrors.email ? "input-error" : ""}
              value={registerForm.email}
              onChange={(event) => updateRegisterField("email", event.target.value)}
              placeholder="voce@empresa.com"
              aria-invalid={Boolean(registerErrors.email)}
              required
            />
            {registerErrors.email && <span className="field-error">{registerErrors.email}</span>}
          </label>

          <label>
            Senha
            <input
              type="password"
              className={registerErrors.password ? "input-error" : ""}
              value={registerForm.password}
              onChange={(event) => updateRegisterField("password", event.target.value)}
              placeholder="Minimo de 8 caracteres"
              aria-invalid={Boolean(registerErrors.password)}
              required
            />
            {registerErrors.password && <span className="field-error">{registerErrors.password}</span>}
          </label>

          <label>
            Nome da empresa
            <input
              value={registerForm.portfolioName}
              onChange={(event) => updateRegisterField("portfolioName", event.target.value)}
              placeholder="Nome da empresa"
            />
          </label>

          <button className="primary-button" disabled={busyKey === "register"}>
            {busyKey === "register" ? "Criando..." : "Criar conta"}
          </button>
        </form>

        <form className="panel" onSubmit={onLogin} noValidate>
          <div className="panel-header">
            <span className="eyebrow">Entrar</span>
            <h2>Acessar sua conta</h2>
          </div>

          <label>
            Email
            <input
              type="email"
              className={loginErrors.email ? "input-error" : ""}
              value={loginForm.email}
              onChange={(event) => updateLoginField("email", event.target.value)}
              placeholder="voce@empresa.com"
              aria-invalid={Boolean(loginErrors.email)}
              required
            />
            {loginErrors.email && <span className="field-error">{loginErrors.email}</span>}
          </label>

          <label>
            Senha
            <input
              type="password"
              className={loginErrors.password ? "input-error" : ""}
              value={loginForm.password}
              onChange={(event) => updateLoginField("password", event.target.value)}
              placeholder="Sua senha"
              aria-invalid={Boolean(loginErrors.password)}
              required
            />
            {loginErrors.password && <span className="field-error">{loginErrors.password}</span>}
          </label>

          <button className="secondary-button" disabled={busyKey === "login"}>
            {busyKey === "login" ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </div>
    </section>
  );
}

function DashboardScreen({
  adminOverview,
  financialEntries,
  financialOverview,
  navigateTo,
  organizations,
  selectedOrganization,
  totalPortfolioMembers,
  user
}) {
  const [trendRange, setTrendRange] = useState(12);
  const cashflowTrend = useMemo(
    () => buildCashflowTrend(financialEntries, trendRange),
    [financialEntries, trendRange]
  );
  const recentEntries = financialEntries.slice(0, 5);
  const projectedValue = cashflowTrend.projectedNet ?? financialOverview.balanceProjection;
  const selectedPortfolioBalance = selectedOrganization?.netCashflow ?? financialOverview.netCashflow;
  const activitySummary = user?.isPlatformAdmin
    ? `${adminOverview?.totalUsers ?? totalPortfolioMembers} usuarios ativos na plataforma.`
    : `${financialOverview.incomeCount} receitas e ${financialOverview.expenseCount} despesas registradas nesta carteira.`;

  return (
    <div className="screen-stack">
      <section className="kpi-grid">
        <MetricCard label="Receitas" value={formatCurrency(financialOverview.totalIncome)} />
        <MetricCard label="Despesas" value={formatCurrency(financialOverview.totalExpenses)} />
        <MetricCard label="Fluxo liquido" value={formatCurrency(financialOverview.netCashflow)} />
        <MetricCard label="Projecao" value={formatCurrency(projectedValue)} accent />
      </section>

      <FinancialTrendPanel
        onRangeChange={setTrendRange}
        projectedValue={projectedValue}
        rangeMonths={trendRange}
        trend={cashflowTrend}
      />

      <section className="dashboard-overview-grid">
        <article className="panel dashboard-spotlight-card">
          <div className="panel-header">
            <span className="eyebrow">Carteira atual</span>
            <h2>{selectedOrganization?.name ?? "Escolha uma carteira"}</h2>
          </div>

          <p>
            {selectedOrganization?.description ??
              "Selecione uma carteira para acompanhar saldo, lancamentos e acessos em um unico fluxo."}
          </p>

          <div className="meta-row">
            <span className="meta-pill">Saldo atual: {formatCurrency(selectedPortfolioBalance)}</span>
            <span className="meta-pill">Lancamentos: {financialOverview.entriesCount ?? 0}</span>
            <span className="meta-pill">Equipe: {selectedOrganization?.membersCount ?? 0}</span>
            <span className="meta-pill">Slug: {selectedOrganization?.slug ?? "--"}</span>
          </div>

          <div className="action-row">
            <button className="primary-button" onClick={() => navigateTo("entries")}>
              Ver lancamentos
            </button>
            <button className="secondary-button" onClick={() => navigateTo("portfolios")}>
              Trocar carteira
            </button>
          </div>
        </article>

        <article className="panel dashboard-summary-card">
          <div className="panel-header">
            <span className="eyebrow">Resumo rapido</span>
            <h2>Hoje na operacao</h2>
          </div>

          <div className="dashboard-summary-grid">
            <article className="dashboard-summary-stat">
              <span>Carteiras</span>
              <strong>{organizations.length}</strong>
              <small>ambientes ativos</small>
            </article>
            <article className="dashboard-summary-stat">
              <span>Acessos</span>
              <strong>{totalPortfolioMembers}</strong>
              <small>pessoas com permissao</small>
            </article>
            <article className="dashboard-summary-stat">
              <span>Perfil</span>
              <strong>{user?.isPlatformAdmin ? "Admin" : "Operador"}</strong>
              <small>nivel de acesso atual</small>
            </article>
            <article className="dashboard-summary-stat">
              <span>No periodo</span>
              <strong>{cashflowTrend.entriesCount}</strong>
              <small>movimentos no grafico</small>
            </article>
          </div>

          <div className="dashboard-note">
            <strong>Leitura do momento</strong>
            <p>{activitySummary}</p>
          </div>
        </article>
      </section>

      <section className="dashboard-recent-grid">
        <article className="panel dashboard-recent-panel">
          <div className="panel-header">
            <span className="eyebrow">Movimentos recentes</span>
            <h2>Ultimos lancamentos</h2>
          </div>

          <div className="user-list">
            {recentEntries.map((entry) => (
              <article key={entry.id} className="entry-row">
                <div>
                  <strong>{entry.description}</strong>
                  <span>{entry.category} • {formatDate(entry.occurredOnUtc)}</span>
                </div>
                <small className={entry.type === "Income" ? "value-positive" : "value-negative"}>
                  {entry.type === "Income" ? "+" : "-"} {formatCurrency(entry.amount)}
                </small>
              </article>
            ))}

            {!recentEntries.length && (
              <div className="empty-state">
                Ainda nao ha lancamentos. Registre receitas e despesas para alimentar o dashboard.
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}

function PortfoliosScreen({
  busyKey,
  createOrganizationForm,
  createOrganizationErrors,
  editOrganizationForm,
  editOrganizationErrors,
  handleCreateOrganization,
  handleDeleteOrganization,
  handleUpdateOrganization,
  organizations,
  selectedOrganization,
  selectedOrganizationId,
  updateCreateOrganizationField,
  updateEditOrganizationField,
  setSelectedOrganizationId
}) {
  return (
    <div className="screen-stack">
      <section className="workspace-crud-grid">
        <aside className="panel">
          <div className="panel-header">
            <span className="eyebrow">Nova carteira</span>
            <h2>Criar carteira financeira</h2>
          </div>

          <form className="stack-form" onSubmit={handleCreateOrganization} noValidate>
            <label>
              Nome da carteira
              <input
                className={createOrganizationErrors.name ? "input-error" : ""}
                value={createOrganizationForm.name}
                onChange={(event) => updateCreateOrganizationField("name", event.target.value)}
                placeholder="Operacao Corporate"
                aria-invalid={Boolean(createOrganizationErrors.name)}
                required
              />
              {createOrganizationErrors.name && (
                <span className="field-error">{createOrganizationErrors.name}</span>
              )}
            </label>

            <label>
              Descricao
              <textarea
                rows="5"
                value={createOrganizationForm.description}
                onChange={(event) => updateCreateOrganizationField("description", event.target.value)}
                placeholder="Use para descrever empresa, carteira, unidade ou estrategia."
              />
            </label>

            <button className="primary-button" disabled={busyKey === "create-organization"}>
              {busyKey === "create-organization" ? "Criando..." : "Criar carteira"}
            </button>
          </form>

          <div className="workspace-list">
            {organizations.map((organization) => (
              <button
                key={organization.id}
                type="button"
                className={`workspace-item ${
                  organization.id === selectedOrganizationId ? "is-active" : ""
                }`}
                onClick={() => setSelectedOrganizationId(organization.id)}
              >
                <div>
                  <strong>{organization.name}</strong>
                  <span>{organization.slug}</span>
                  <span className="portfolio-summary">
                    {organization.entriesCount} movimentos • saldo {formatCurrency(organization.netCashflow)}
                  </span>
                </div>
                <small>{organization.membersCount} acessos</small>
              </button>
            ))}
          </div>
        </aside>

        <section className="panel">
          {selectedOrganization ? (
            <>
              <div className="panel-header">
                <span className="eyebrow">Editar carteira</span>
                <h2>{selectedOrganization.name}</h2>
              </div>

              <div className="meta-row">
                <span className="meta-pill">Papel: {selectedOrganization.role}</span>
                <span className="meta-pill">Slug: {selectedOrganization.slug}</span>
                <span className="meta-pill">
                  Saldo: {formatCurrency(selectedOrganization.netCashflow)}
                </span>
                <span className="meta-pill">
                  Atualizado: {formatDate(selectedOrganization.updatedAtUtc)}
                </span>
              </div>

              <form className="stack-form" onSubmit={handleUpdateOrganization} noValidate>
                <label>
                  Nome da carteira
                  <input
                    className={editOrganizationErrors.name ? "input-error" : ""}
                    value={editOrganizationForm.name}
                    onChange={(event) => updateEditOrganizationField("name", event.target.value)}
                    aria-invalid={Boolean(editOrganizationErrors.name)}
                    disabled={!selectedOrganization.canEdit}
                    required
                  />
                  {editOrganizationErrors.name && (
                    <span className="field-error">{editOrganizationErrors.name}</span>
                  )}
                </label>

                <label>
                  Descricao
                  <textarea
                    rows="8"
                    value={editOrganizationForm.description}
                    onChange={(event) => updateEditOrganizationField("description", event.target.value)}
                    disabled={!selectedOrganization.canEdit}
                  />
                </label>

                <div className="action-row">
                  <button
                    className="primary-button"
                    disabled={!selectedOrganization.canEdit || busyKey === "update-organization"}
                  >
                    {busyKey === "update-organization" ? "Salvando..." : "Salvar alteracoes"}
                  </button>

                  <button
                    type="button"
                    className="danger-button"
                    disabled={!selectedOrganization.canDelete || busyKey === "delete-organization"}
                    onClick={handleDeleteOrganization}
                  >
                    {busyKey === "delete-organization" ? "Excluindo..." : "Excluir carteira"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="empty-state large">
              Crie ou selecione uma carteira para abrir a tela de edicao.
            </div>
          )}
        </section>
      </section>
    </div>
  );
}

function EntriesScreen({
  busyKey,
  editingEntryId,
  entryErrors,
  entryForm,
  financialEntries,
  financialOverview,
  financialEntryTypes,
  handleDeleteEntry,
  handleSaveEntry,
  resetEntryEditor,
  selectedOrganization,
  startEditEntry,
  updateEntryField
}) {
  if (!selectedOrganization) {
    return (
      <section className="panel">
        <div className="empty-state large">
          Selecione uma carteira antes de registrar receitas e despesas.
        </div>
      </section>
    );
  }

  return (
    <div className="screen-stack">
      <section className="kpi-grid">
        <MetricCard label="Receitas" value={formatCurrency(financialOverview.totalIncome)} />
        <MetricCard label="Despesas" value={formatCurrency(financialOverview.totalExpenses)} />
        <MetricCard label="Saldo liquido" value={formatCurrency(financialOverview.netCashflow)} />
        <MetricCard label="Lancamentos" value={financialOverview.entriesCount} accent />
      </section>

      <section className="content-grid entries-grid">
        <article className="panel">
          <div className="panel-header">
            <span className="eyebrow">
              {editingEntryId ? "Editar lancamento" : "Novo lancamento"}
            </span>
            <h2>{selectedOrganization.name}</h2>
          </div>

          <form className="stack-form" onSubmit={handleSaveEntry} noValidate>
            <label>
              Descricao
              <input
                className={entryErrors.description ? "input-error" : ""}
                value={entryForm.description}
                onChange={(event) => updateEntryField("description", event.target.value)}
                placeholder="Recebimento contrato abril"
                aria-invalid={Boolean(entryErrors.description)}
                disabled={!selectedOrganization.canManageFinancialEntries}
                required
              />
              {entryErrors.description && (
                <span className="field-error">{entryErrors.description}</span>
              )}
            </label>

            <div className="split-grid">
              <label>
                Categoria
                <input
                  className={entryErrors.category ? "input-error" : ""}
                  value={entryForm.category}
                  onChange={(event) => updateEntryField("category", event.target.value)}
                  placeholder="Receita recorrente"
                  aria-invalid={Boolean(entryErrors.category)}
                  disabled={!selectedOrganization.canManageFinancialEntries}
                  required
                />
                {entryErrors.category && <span className="field-error">{entryErrors.category}</span>}
              </label>

              <label>
                Tipo
                <select
                  value={entryForm.type}
                  onChange={(event) => updateEntryField("type", normalizeFinancialEntryType(event.target.value))}
                  disabled={!selectedOrganization.canManageFinancialEntries}
                >
                  {financialEntryTypes.map((type) => (
                    <option key={type} value={type}>
                      {type === "Income" ? "Receita" : "Despesa"}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="split-grid">
              <label>
                Valor
                <div className="currency-field">
                  <span>R$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    className={entryErrors.amount ? "input-error" : ""}
                    value={entryForm.amount}
                    onChange={(event) => updateEntryField("amount", event.target.value)}
                    placeholder="0,00"
                    aria-invalid={Boolean(entryErrors.amount)}
                    disabled={!selectedOrganization.canManageFinancialEntries}
                    required
                  />
                </div>
                {entryErrors.amount && <span className="field-error">{entryErrors.amount}</span>}
              </label>

              <label>
                Data
                <input
                  type="date"
                  className={entryErrors.occurredOnUtc ? "input-error" : ""}
                  value={entryForm.occurredOnUtc}
                  onChange={(event) => updateEntryField("occurredOnUtc", event.target.value)}
                  aria-invalid={Boolean(entryErrors.occurredOnUtc)}
                  disabled={!selectedOrganization.canManageFinancialEntries}
                  required
                />
                {entryErrors.occurredOnUtc && (
                  <span className="field-error">{entryErrors.occurredOnUtc}</span>
                )}
              </label>
            </div>

            <label>
              Contraparte
              <input
                value={entryForm.counterparty}
                onChange={(event) => updateEntryField("counterparty", event.target.value)}
                placeholder="Cliente, banco ou fornecedor"
                disabled={!selectedOrganization.canManageFinancialEntries}
              />
            </label>

            <label>
              Observacoes
              <textarea
                rows="5"
                value={entryForm.notes}
                onChange={(event) => updateEntryField("notes", event.target.value)}
                placeholder="Detalhes importantes para auditoria ou acompanhamento."
                disabled={!selectedOrganization.canManageFinancialEntries}
              />
            </label>

            {!selectedOrganization.canManageFinancialEntries && (
              <div className="empty-state">
                Seu papel nesta carteira permite consulta, mas nao edicao de lancamentos.
              </div>
            )}

            <div className="action-row">
              <button
                className="primary-button"
                disabled={
                  !selectedOrganization.canManageFinancialEntries ||
                  busyKey === "create-entry" ||
                  busyKey === "update-entry"
                }
              >
                {busyKey === "create-entry" || busyKey === "update-entry"
                  ? "Salvando..."
                  : editingEntryId
                    ? "Atualizar lancamento"
                    : "Salvar lancamento"}
              </button>

              {editingEntryId && (
                <button type="button" className="subtle-button" onClick={resetEntryEditor}>
                  Cancelar edicao
                </button>
              )}
            </div>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <span className="eyebrow">Historico</span>
            <h2>Lancamentos financeiros</h2>
          </div>

          <div className="entry-list">
            {financialEntries.map((entry) => (
              <article key={entry.id} className="entry-card">
                <div className="entry-topline">
                  <div>
                    <strong>{entry.description}</strong>
                    <span>
                      {entry.category}
                      {entry.counterparty ? ` • ${entry.counterparty}` : ""}
                    </span>
                  </div>
                  <small className={entry.type === "Income" ? "value-positive" : "value-negative"}>
                    {entry.type === "Income" ? "+" : "-"} {formatCurrency(entry.amount)}
                  </small>
                </div>

                <p>{entry.notes || "Sem observacoes adicionais para este lancamento."}</p>

                <div className="meta-row">
                  <span className="meta-pill">
                    {entry.type === "Income" ? "Receita" : "Despesa"}
                  </span>
                  <span className="meta-pill">{formatDate(entry.occurredOnUtc)}</span>
                </div>

                <div className="action-row">
                  <button
                    type="button"
                    className="subtle-button"
                    disabled={!selectedOrganization.canManageFinancialEntries}
                    onClick={() => startEditEntry(entry)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="ghost-danger"
                    disabled={
                      !selectedOrganization.canManageFinancialEntries ||
                      busyKey === `delete-entry-${entry.id}`
                    }
                    onClick={() => handleDeleteEntry(entry)}
                  >
                    {busyKey === `delete-entry-${entry.id}` ? "Excluindo..." : "Excluir"}
                  </button>
                </div>
              </article>
            ))}

            {!financialEntries.length && (
              <div className="empty-state">
                Ainda nao ha movimentacoes. Cadastre a primeira receita ou despesa desta carteira.
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}

function TeamScreen({
  busyKey,
  handleAddMember,
  handleRemoveMember,
  handleSaveMemberRole,
  memberForm,
  memberErrors,
  memberRoleDrafts,
  members,
  navigateTo,
  organizationRoles,
  selectedOrganization,
  updateMemberField,
  setMemberRoleDrafts
}) {
  if (!selectedOrganization) {
    return (
      <section className="panel">
        <div className="empty-state large">
          <div>
            <strong>Escolha uma carteira primeiro.</strong>
            <p>Abra a tela de carteiras para definir em qual operacao a equipe vai atuar.</p>
            <button className="primary-button" onClick={() => navigateTo("portfolios")}>
              Ir para carteiras
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="screen-stack">
      <section className="content-grid">
        <article className="panel">
          <div className="panel-header">
            <span className="eyebrow">Novo acesso</span>
            <h2>{selectedOrganization.name}</h2>
          </div>

          <form className="stack-form" onSubmit={handleAddMember} noValidate>
            <label>
              Email do membro
              <input
                className={memberErrors.email ? "input-error" : ""}
                value={memberForm.email}
                onChange={(event) => updateMemberField("email", event.target.value)}
                placeholder="financeiro@empresa.com"
                aria-invalid={Boolean(memberErrors.email)}
                disabled={!selectedOrganization.canManageMembers}
                required
              />
              {memberErrors.email && <span className="field-error">{memberErrors.email}</span>}
            </label>

            <label>
              Papel
              <select
                value={memberForm.role}
                onChange={(event) => updateMemberField("role", event.target.value)}
                disabled={!selectedOrganization.canManageMembers}
              >
                {organizationRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>

            <button
              className="secondary-button"
              disabled={!selectedOrganization.canManageMembers || busyKey === "add-member"}
            >
              {busyKey === "add-member" ? "Adicionando..." : "Adicionar membro"}
            </button>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <span className="eyebrow">Governanca</span>
            <h2>Seguranca da operacao</h2>
          </div>

          <div className="quick-list">
            <article>
              <strong>Owner</strong>
              <p>Controla a carteira, a equipe e as definicoes centrais da operacao.</p>
            </article>
            <article>
              <strong>Admin</strong>
              <p>Opera o dia a dia financeiro e organiza pessoas e permissões.</p>
            </article>
            <article>
              <strong>Member</strong>
              <p>Acompanha e colabora sem acesso total de governanca.</p>
            </article>
          </div>
        </article>
      </section>

      <section className="panel">
        <div className="panel-header">
          <span className="eyebrow">Equipe financeira</span>
          <h2>Pessoas com acesso</h2>
        </div>

        <div className="member-list">
          {members.map((member) => (
            <article key={member.id} className="member-card">
              <div className="member-copy">
                <strong>{member.fullName}</strong>
                <span>{member.email}</span>
              </div>

              <div className="member-actions">
                <select
                  value={memberRoleDrafts[member.id] ?? member.role}
                  onChange={(event) =>
                    setMemberRoleDrafts((current) => ({
                      ...current,
                      [member.id]: event.target.value
                    }))
                  }
                  disabled={!selectedOrganization.canManageMembers}
                >
                  {organizationRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="subtle-button"
                  disabled={
                    !selectedOrganization.canManageMembers || busyKey === `member-role-${member.id}`
                  }
                  onClick={() => handleSaveMemberRole(member.id)}
                >
                  {busyKey === `member-role-${member.id}` ? "Salvando..." : "Salvar"}
                </button>

                <button
                  type="button"
                  className="ghost-danger"
                  disabled={
                    (!selectedOrganization.canManageMembers && !member.isCurrentUser) ||
                    busyKey === `remove-member-${member.id}`
                  }
                  onClick={() => handleRemoveMember(member)}
                >
                  {busyKey === `remove-member-${member.id}`
                    ? "Removendo..."
                    : member.isCurrentUser
                      ? "Sair"
                      : "Remover"}
                </button>
              </div>
            </article>
          ))}

          {!members.length && (
            <div className="empty-state">
              Nenhuma pessoa adicionada ainda para esta carteira.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function PlatformScreen({ adminOverview, users }) {
  return (
    <div className="screen-stack">
      <section className="kpi-grid">
        <MetricCard label="Usuarios" value={adminOverview?.totalUsers ?? 0} />
        <MetricCard label="Carteiras" value={adminOverview?.totalOrganizations ?? 0} />
        <MetricCard label="Acessos" value={adminOverview?.totalMemberships ?? 0} />
        <MetricCard label="Movimentos" value={adminOverview?.totalFinancialEntries ?? 0} accent />
      </section>

      <section className="panel">
        <div className="panel-header">
          <span className="eyebrow">Base cadastrada</span>
          <h2>Usuarios da plataforma</h2>
        </div>

        <div className="meta-row">
          <span className="meta-pill">Receitas: {formatCurrency(adminOverview?.totalIncome ?? 0)}</span>
          <span className="meta-pill">Despesas: {formatCurrency(adminOverview?.totalExpenses ?? 0)}</span>
          <span className="meta-pill">Fluxo liquido: {formatCurrency(adminOverview?.netCashflow ?? 0)}</span>
        </div>

        <div className="user-list">
          {users.map((platformUser) => (
            <article key={platformUser.id} className="user-row">
              <div>
                <strong>{platformUser.fullName}</strong>
                <span>{platformUser.email}</span>
              </div>
              <small>
                {platformUser.organizationsCount} carteira
                {platformUser.organizationsCount === 1 ? "" : "s"}
              </small>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function FinancialTrendPanel({ onRangeChange, projectedValue, rangeMonths, trend }) {
  const [visibleSeries, setVisibleSeries] = useState(createTrendVisibility);

  if (!trend.actualBuckets.length) {
    return (
      <section className="panel trend-panel">
        <div className="panel-header">
          <span className="eyebrow">Performance</span>
          <h2>Receitas, despesas e projeção</h2>
        </div>

        <div className="trend-empty">
          Registre alguns lancamentos para ver a evolucao da operacao e a projecao do proximo periodo.
        </div>
      </section>
    );
  }

  const allSeriesActive = Object.values(visibleSeries).every(Boolean);
  const visibleRange = createVisibleTrendRange(trend, visibleSeries);
  const svgWidth = 760;
  const svgHeight = 300;
  const chartLeft = 34;
  const chartRight = svgWidth - 28;
  const chartTop = 20;
  const chartBottom = 240;
  const totalPoints = trend.axisLabels.length;
  const xPositions = createChartXPositions(totalPoints, chartLeft, chartRight);
  const stepX =
    xPositions.length > 1
      ? xPositions[1] - xPositions[0]
      : (chartRight - chartLeft);
  const barWidth = Math.min(24, stepX * 0.22);
  const y = createChartScale(visibleRange.minValue, visibleRange.maxValue, chartTop, chartBottom);
  const zeroY = y(0);

  const actualPoints = trend.actualBuckets.map((bucket, index) => ({
    ...bucket,
    x: xPositions[index]
  }));
  const projectionPoints = trend.projectionBuckets.map((bucket) => {
    const index = trend.axisLabels.findIndex((label) => label.key === bucket.axisKey);

    return {
      ...bucket,
      x: xPositions[Math.max(index, 0)]
    };
  });
  const actualNetPoints = actualPoints.filter((point) => typeof point.net === "number");
  const currentActualPoint = actualPoints.find((point) => point.isCurrentMonth) ?? actualPoints[0];
  const projectionPathPoints = currentActualPoint
    ? [
        {
          x: currentActualPoint.x,
          net: typeof currentActualPoint.net === "number" ? currentActualPoint.net : 0
        },
        ...projectionPoints
      ]
    : projectionPoints;
  const netPath = buildLinePath(actualNetPoints, y, "net");
  const projectionPath = buildLinePath(projectionPathPoints, y, "net");
  const gridValues = createGridValues(visibleRange.minValue, visibleRange.maxValue);
  const averageNet = roundMoney(
    trend.actualBuckets.reduce((accumulator, bucket) => accumulator + (bucket.net ?? 0), 0) /
      Math.max(trend.actualBuckets.filter((bucket) => typeof bucket.net === "number").length, 1)
  );
  const seriesOptions = [
    { key: "income", label: "Receitas", dotClassName: "income-dot" },
    { key: "expense", label: "Despesas", dotClassName: "expense-dot" },
    { key: "net", label: "Fluxo liquido", dotClassName: "net-dot" },
    { key: "projection", label: "Projecao", dotClassName: "projection-dot" }
  ];

  function toggleSeries(seriesKey) {
    setVisibleSeries((current) => {
      const currentActiveCount = Object.values(current).filter(Boolean).length;

      if (current[seriesKey] && currentActiveCount === 1) {
        return current;
      }

      return {
        ...current,
        [seriesKey]: !current[seriesKey]
      };
    });
  }

  return (
    <section className="panel trend-panel">
      <div className="trend-header">
        <div>
          <span className="eyebrow">Performance</span>
          <h2>Receitas, despesas e projeção</h2>
          <p className="trend-subtitle">
            Escolha o periodo e mostre apenas os indicadores que fazem sentido para a leitura do momento.
          </p>
        </div>

        <div className="trend-actions">
          <div className="trend-range-switch" role="group" aria-label="Filtrar periodo do grafico">
            {trendRangeOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`trend-filter-button ${rangeMonths === option.value ? "is-active" : ""}`}
                onClick={() => onRangeChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="trend-reset-button"
            disabled={allSeriesActive}
            onClick={() => setVisibleSeries(createTrendVisibility())}
          >
            Mostrar tudo
          </button>
        </div>
      </div>

      <div className="trend-legend" role="group" aria-label="Filtrar series do grafico">
        {seriesOptions.map((series) => (
          <button
            key={series.key}
            type="button"
            className={`trend-legend-item ${visibleSeries[series.key] ? "is-active" : "is-muted"}`}
            aria-pressed={visibleSeries[series.key]}
            onClick={() => toggleSeries(series.key)}
          >
            <i className={`legend-dot ${series.dotClassName}`} />
            {series.label}
          </button>
        ))}
      </div>

      <div className="trend-meta">
        <span className="meta-pill">
          {rangeMonths === 1 ? "Mes atual" : `Proximos ${rangeMonths} meses`}
        </span>
        <span className="meta-pill">{trend.entriesCount} lancamentos no periodo</span>
        <span className="meta-pill">Media liquida: {formatCurrency(averageNet)}</span>
        <span className="meta-pill">Proximo periodo: {formatCurrency(projectedValue)}</span>
      </div>

      <div className="trend-chart-shell">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="trend-svg" role="img" aria-label="Grafico de receitas, despesas, fluxo liquido e projecao">
          {gridValues.map((value) => (
            <g key={value}>
              <line
                x1={chartLeft}
                y1={y(value)}
                x2={chartRight}
                y2={y(value)}
                className={value === 0 ? "trend-zero-line" : "trend-grid-line"}
              />
              <text x={6} y={y(value) + 4} className="trend-axis-label">
                {formatCompactCurrency(value)}
              </text>
            </g>
          ))}

          {actualPoints.map((point) => {
            const incomeY = y(point.income);
            const expenseY = y(-point.expense);

            return (
              <g key={point.key}>
                <title>
                  {`${point.label}: receitas ${formatCurrency(point.income)}, despesas ${formatCurrency(point.expense)} e fluxo liquido ${formatCurrency(point.net)}.`}
                </title>
                {visibleSeries.income && point.income > 0 && (
                  <rect
                    x={point.x - barWidth - 3}
                    y={Math.min(incomeY, zeroY)}
                    width={barWidth}
                    height={Math.max(2, Math.abs(zeroY - incomeY))}
                    rx="9"
                    className="trend-income-bar"
                  />
                )}
                {visibleSeries.expense && point.expense > 0 && (
                  <rect
                    x={point.x + 3}
                    y={Math.min(expenseY, zeroY)}
                    width={barWidth}
                    height={Math.max(2, Math.abs(expenseY - zeroY))}
                    rx="9"
                    className="trend-expense-bar"
                  />
                )}
              </g>
            );
          })}

          {visibleSeries.net && <path d={netPath} className="trend-net-line" />}
          {visibleSeries.projection && projectionPath && (
            <g>
              <title>{`Projecao a partir de ${projectionPoints[0]?.label ?? "proximo periodo"}: ${formatCurrency(projectedValue)}.`}</title>
              <path d={projectionPath} className="trend-projection-line" />
            </g>
          )}

          {visibleSeries.net &&
            actualNetPoints.map((point) => (
              <circle
                key={`${point.key}-net`}
                cx={point.x}
                cy={y(point.net)}
                r="4.5"
                className="trend-net-point"
              />
            ))}

          {visibleSeries.projection &&
            projectionPoints.map((point) => (
              <g key={`${point.key}-projection`}>
                <title>{`Fluxo projetado em ${point.label}: ${formatCurrency(point.net)}.`}</title>
                <circle
                  cx={point.x}
                  cy={y(point.net)}
                  r="5"
                  className="trend-projection-point"
                />
              </g>
            ))}

          {trend.axisLabels.map((label, index) => (
            <text
              key={`${label.key}-label`}
              x={xPositions[index]}
              y={272}
              textAnchor="middle"
              className={`trend-x-label ${label.isProjection ? "projection-label" : ""}`}
            >
              {label.label}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}

function MetricCard({ accent = false, label, value }) {
  const valueClassName = `metric-value ${String(value).includes("R$") ? "is-currency" : ""}`;

  return (
    <article className={`metric-card ${accent ? "accent-card" : ""}`}>
      <span>{label}</span>
      <strong className={valueClassName}>{value}</strong>
    </article>
  );
}

function normalizeScreen(value, isPlatformAdmin = false) {
  const rawValue = String(value ?? "")
    .replace(/^#\/?/, "")
    .trim()
    .toLowerCase();

  const candidate = rawValue || "dashboard";

  if (candidate === "platform" && !isPlatformAdmin) {
    return "dashboard";
  }

  return screenMeta[candidate] ? candidate : "dashboard";
}

function buildCashflowTrend(entries, monthsBack = 6) {
  if (!entries.length) {
    return {
      actualBuckets: [],
      axisLabels: [],
      entriesCount: 0,
      projectionBuckets: [],
      projectedNet: null,
      minValue: -1,
      maxValue: 1
    };
  }

  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const currentDate = new Date();
  const months = [];

  for (let offset = 0; offset < monthsBack; offset += 1) {
    months.push(new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() + offset, 1)));
  }

  const bucketsByKey = Object.fromEntries(
    months.map((date, index) => {
      const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
      return [
        key,
        {
          key,
          label: monthNames[date.getUTCMonth()],
          income: 0,
          expense: 0,
          net: index === 0 ? 0 : null,
          hasEntries: false,
          isCurrentMonth: index === 0,
          axisKey: key
        }
      ];
    })
  );
  let entriesCount = 0;

  for (const entry of entries) {
    const occurredOnUtc = new Date(entry.occurredOnUtc);
    const key = `${occurredOnUtc.getUTCFullYear()}-${occurredOnUtc.getUTCMonth()}`;
    const bucket = bucketsByKey[key];

    if (!bucket) {
      continue;
    }

    entriesCount += 1;
    bucket.hasEntries = true;

    if (entry.type === "Income") {
      bucket.income += Number(entry.amount);
    } else {
      bucket.expense += Number(entry.amount);
    }
  }

  const actualBuckets = months.map((date) => {
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const bucket = bucketsByKey[key];
    const income = roundMoney(bucket.income);
    const expense = roundMoney(bucket.expense);

    return {
      ...bucket,
      income,
      expense,
      net: bucket.isCurrentMonth || bucket.hasEntries ? roundMoney(income - expense) : null
    };
  });
  const projectedNet = calculateProjectedNet(entries, currentDate);
  const projectionBuckets =
    monthsBack === 1
      ? (() => {
          const nextMonth = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() + 1, 1));
          return [
            {
              key: `projection-${nextMonth.getUTCFullYear()}-${nextMonth.getUTCMonth()}`,
              axisKey: `projection-axis-${nextMonth.getUTCFullYear()}-${nextMonth.getUTCMonth()}`,
              label: `${monthNames[nextMonth.getUTCMonth()]}+`,
              net: projectedNet
            }
          ];
        })()
      : months.slice(1).map((date) => ({
          key: `projection-${date.getUTCFullYear()}-${date.getUTCMonth()}`,
          axisKey: `${date.getUTCFullYear()}-${date.getUTCMonth()}`,
          label: monthNames[date.getUTCMonth()],
          net: projectedNet
        }));

  const axisLabels =
    monthsBack === 1
      ? [
          {
            key: actualBuckets[0].axisKey,
            label: actualBuckets[0].label,
            isProjection: false
          },
          {
            key: projectionBuckets[0].axisKey,
            label: projectionBuckets[0].label,
            isProjection: true
          }
        ]
      : actualBuckets.map((bucket, index) => ({
          key: bucket.axisKey,
          label: index === 0 ? `${bucket.label}` : bucket.label,
          isProjection: index > 0
        }));

  const chartValues = actualBuckets.flatMap((bucket) => [
    bucket.income,
    -bucket.expense,
    typeof bucket.net === "number" ? bucket.net : 0
  ]);
  chartValues.push(...projectionBuckets.map((bucket) => bucket.net));

  const minValue = Math.min(0, ...chartValues);
  const maxValue = Math.max(0, ...chartValues);
  const padding = Math.max(
    (maxValue - minValue) * 0.12,
    Math.max(Math.abs(maxValue), Math.abs(minValue)) * 0.08,
    50
  );

  return {
    actualBuckets,
    axisLabels,
    entriesCount,
    projectionBuckets,
    projectedNet,
    minValue: roundMoney(minValue - padding),
    maxValue: roundMoney(maxValue + padding)
  };
}

function createVisibleTrendRange(trend, visibleSeries) {
  const values = [];

  if (visibleSeries.income) {
    values.push(...trend.actualBuckets.map((bucket) => bucket.income));
  }

  if (visibleSeries.expense) {
    values.push(...trend.actualBuckets.map((bucket) => -bucket.expense));
  }

  if (visibleSeries.net) {
    values.push(
      ...trend.actualBuckets
        .map((bucket) => bucket.net)
        .filter((value) => typeof value === "number")
    );
  }

  if (visibleSeries.projection && trend.projectionBuckets.length) {
    values.push(...trend.projectionBuckets.map((bucket) => bucket.net));

    const currentNet = trend.actualBuckets[0]?.net;

    if (typeof currentNet === "number") {
      values.push(currentNet);
    }
  }

  if (!values.length) {
    return {
      minValue: trend.minValue,
      maxValue: trend.maxValue
    };
  }

  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const dominantValue = Math.max(Math.abs(minValue), Math.abs(maxValue), 1);
  const padding = Math.max((maxValue - minValue) * 0.12, dominantValue * 0.08, 50);

  return {
    minValue: roundMoney(minValue - padding),
    maxValue: roundMoney(maxValue + padding)
  };
}

function calculateProjectedNet(entries, currentDate) {
  const buckets = new Map();

  for (let offset = 2; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() - offset, 1));
    buckets.set(`${date.getUTCFullYear()}-${date.getUTCMonth()}`, {
      income: 0,
      expense: 0
    });
  }

  for (const entry of entries) {
    const occurredOnUtc = new Date(entry.occurredOnUtc);
    const key = `${occurredOnUtc.getUTCFullYear()}-${occurredOnUtc.getUTCMonth()}`;
    const bucket = buckets.get(key);

    if (!bucket) {
      continue;
    }

    if (entry.type === "Income") {
      bucket.income += Number(entry.amount);
    } else {
      bucket.expense += Number(entry.amount);
    }
  }

  const nets = Array.from(buckets.values()).map((bucket) => roundMoney(bucket.income - bucket.expense));

  return roundMoney(
    nets.reduce((accumulator, value) => accumulator + value, 0) /
      Math.max(nets.length, 1)
  );
}

function createChartScale(minValue, maxValue, top, bottom) {
  const range = maxValue - minValue || 1;
  const height = bottom - top;

  return (value) => bottom - (((value - minValue) / range) * height);
}

function createChartXPositions(totalPoints, left, right) {
  const width = right - left;

  if (totalPoints <= 1) {
    return [left + (width / 2)];
  }

  if (totalPoints === 2) {
    return [left + (width * 0.32), left + (width * 0.72)];
  }

  const inset = Math.min(width * 0.08, 44);
  const start = left + inset;
  const end = right - inset;
  const step = (end - start) / (totalPoints - 1);

  return Array.from({ length: totalPoints }, (_, index) => start + (step * index));
}

function buildLinePath(points, scaleY, valueKey) {
  if (!points.length) {
    return "";
  }

  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${scaleY(point[valueKey])}`)
    .join(" ");
}

function createGridValues(minValue, maxValue) {
  const steps = 4;
  const values = [];

  for (let index = 0; index <= steps; index += 1) {
    values.push(minValue + (((maxValue - minValue) / steps) * index));
  }

  return values.map((value) => roundMoney(value));
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function formatCompactCurrency(value) {
  const signal = value < 0 ? "-" : "";
  const absoluteValue = Math.abs(Number(value));

  if (absoluteValue >= 1000000) {
    return `${signal}${(absoluteValue / 1000000).toFixed(absoluteValue >= 10000000 ? 0 : 1)}M`;
  }

  if (absoluteValue >= 1000) {
    return `${signal}${(absoluteValue / 1000).toFixed(absoluteValue >= 10000 ? 0 : 1)}k`;
  }

  return `${signal}${Math.round(absoluteValue)}`;
}

function normalizeFinancialEntryType(value) {
  return value === "Income" || value === 1 ? "Income" : "Expense";
}

function toApiFinancialEntryType(value) {
  return financialEntryTypeMap[normalizeFinancialEntryType(value)];
}

function validateRegisterForm(form) {
  const errors = {};

  if (!form.fullName.trim()) {
    errors.fullName = "Informe seu nome.";
  }

  if (!form.email.trim()) {
    errors.email = "Informe seu email.";
  } else if (!isValidEmail(form.email)) {
    errors.email = "Digite um email valido.";
  }

  if (!form.password.trim()) {
    errors.password = "Informe uma senha.";
  } else if (form.password.trim().length < 8) {
    errors.password = "A senha precisa ter pelo menos 8 caracteres.";
  }

  return errors;
}

function validateLoginForm(form) {
  const errors = {};

  if (!form.email.trim()) {
    errors.email = "Informe seu email.";
  } else if (!isValidEmail(form.email)) {
    errors.email = "Digite um email valido.";
  }

  if (!form.password.trim()) {
    errors.password = "Informe sua senha.";
  }

  return errors;
}

function validateOrganizationForm(form) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = "Informe o nome da carteira.";
  }

  return errors;
}

function validateMemberForm(form) {
  const errors = {};

  if (!form.email.trim()) {
    errors.email = "Informe o email do membro.";
  } else if (!isValidEmail(form.email)) {
    errors.email = "Digite um email valido.";
  }

  return errors;
}

function validateEntryForm(form) {
  const errors = {};

  if (!form.description.trim()) {
    errors.description = "Informe a descricao do lancamento.";
  }

  if (!form.category.trim()) {
    errors.category = "Informe a categoria.";
  }

  if (!String(form.amount).trim()) {
    errors.amount = "Informe o valor.";
  } else if (Number(form.amount) <= 0) {
    errors.amount = "O valor precisa ser maior que zero.";
  }

  if (!form.occurredOnUtc) {
    errors.occurredOnUtc = "Informe a data do lancamento.";
  }

  return errors;
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function removeFieldError(currentErrors, field) {
  if (!currentErrors[field]) {
    return currentErrors;
  }

  const nextErrors = { ...currentErrors };
  delete nextErrors[field];
  return nextErrors;
}

function mapLoginErrors(error) {
  const message = String(error?.message ?? "");
  const normalized = message.toLowerCase();

  if (normalized.includes("email")) {
    return { email: message };
  }

  if (normalized.includes("senha")) {
    return { password: message };
  }

  return emptyFormErrors;
}

function mapRegisterErrors(error) {
  const message = String(error?.message ?? "");
  const normalized = message.toLowerCase();

  if (normalized.includes("nome")) {
    return { fullName: message };
  }

  if (normalized.includes("email")) {
    return { email: message };
  }

  if (normalized.includes("senha")) {
    return { password: message };
  }

  return emptyFormErrors;
}

function mapOrganizationErrors(error) {
  const message = String(error?.message ?? "");
  const normalized = message.toLowerCase();

  if (normalized.includes("nome")) {
    return { name: message };
  }

  return emptyFormErrors;
}

function mapMemberErrors(error) {
  const message = String(error?.message ?? "");
  const normalized = message.toLowerCase();

  if (normalized.includes("email") || normalized.includes("usuario")) {
    return { email: message };
  }

  return emptyFormErrors;
}

function mapEntryErrors(error) {
  const message = String(error?.message ?? "");
  const normalized = message.toLowerCase();

  if (normalized.includes("descricao")) {
    return { description: message };
  }

  if (normalized.includes("categoria")) {
    return { category: message };
  }

  if (normalized.includes("valor")) {
    return { amount: message };
  }

  if (normalized.includes("data")) {
    return { occurredOnUtc: message };
  }

  return emptyFormErrors;
}

function emptyFinancialOverview() {
  return {
    totalIncome: 0,
    totalExpenses: 0,
    netCashflow: 0,
    balanceProjection: 0,
    entriesCount: 0,
    incomeCount: 0,
    expenseCount: 0,
    updatedAtUtc: null
  };
}

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function toDateInput(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function toUtcDate(value) {
  return `${value}T12:00:00.000Z`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(Number(value || 0));
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export default App;
