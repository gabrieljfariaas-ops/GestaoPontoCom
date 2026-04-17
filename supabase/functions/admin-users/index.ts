import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type UserAction = 'create' | 'update' | 'delete'

type UserPayload = {
  action: UserAction
  userId?: number
  nome?: string
  email?: string
  password?: string | null
  perfil?: 'admin' | 'gestor' | 'especialista'
  especialista_id?: number | null
  first_login?: boolean
  perms?: string[]
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function assertEnv(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`)
  return value
}

function normalizePerms(perms: unknown) {
  return Array.isArray(perms) ? perms.filter((item) => typeof item === 'string') : []
}

function normalizeEspecialistaId(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  const id = Number(value)
  return Number.isFinite(id) && id > 0 ? id : null
}

function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object') {
    const maybeMessage = Reflect.get(error, 'message')
    const maybeDetails = Reflect.get(error, 'details')
    const maybeHint = Reflect.get(error, 'hint')
    const maybeCode = Reflect.get(error, 'code')
    const parts = [maybeMessage, maybeDetails, maybeHint, maybeCode]
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => String(item).trim())
    if (parts.length) return parts.join(' | ')
  }
  return 'Falha inesperada'
}

function humanizeErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  if (normalized.includes('a user with this email address has already been registered')) {
    return 'Ja existe um usuario cadastrado com este e-mail.'
  }
  if (normalized.includes('duplicate key value violates unique constraint') && normalized.includes('usuarios_email_key')) {
    return 'Ja existe um usuario interno cadastrado com este e-mail.'
  }
  if (normalized.includes('duplicate key value violates unique constraint') && normalized.includes('uq_usuario_especialista')) {
    return 'Este especialista ja esta vinculado a outro usuario.'
  }
  if (normalized.includes('usuarios_especialista_id_fkey')) {
    return 'O especialista selecionado nao existe mais. Escolha outro ou deixe em branco.'
  }
  return message
}

function errorStatus(error: unknown) {
  const code = error && typeof error === 'object' ? Reflect.get(error, 'status') : null
  if (typeof code === 'number' && Number.isFinite(code)) return code
  const message = errorMessage(error).toLowerCase()
  if (message.includes('não identificado') || message.includes('token') || message.includes('sessão expirada')) return 401
  if (message.includes('somente administradores')) return 403
  if (message.includes('obrigatório') || message.includes('pelo menos 6 caracteres')) return 400
  return 400
}

async function requireAdmin(authorization: string | null, supabaseUrl: string, anonKey: string, serviceRoleKey: string) {
  if (!authorization) throw new Error('Token de autorização ausente')
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  })
  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData.user) throw new Error('Usuário autenticado não identificado')
  const { data: currentUser, error: currentUserError } = await adminClient
    .from('usuarios')
    .select('id, perfil, auth_id')
    .eq('auth_id', authData.user.id)
    .single()
  if (currentUserError || !currentUser) throw new Error('Seu usuário não está vinculado à tabela usuarios')
  if (currentUser.perfil !== 'admin') throw new Error('Somente administradores podem gerenciar usuários')
  return { adminClient, currentUser }
}

async function syncAuthMetadata(adminClient: ReturnType<typeof createClient>, authId: string, metadata: Record<string, unknown>) {
  const { error } = await adminClient.auth.admin.updateUserById(authId, { user_metadata: metadata })
  if (error) throw error
}

async function findAuthUserByEmail(adminClient: ReturnType<typeof createClient>, email: string) {
  let page = 1
  while (page <= 20) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const users = data?.users || []
    const found = users.find((user) => String(user.email || '').toLowerCase() === email.toLowerCase())
    if (found) return found
    if (users.length < 200) break
    page += 1
  }
  return null
}

async function ensureInternalUserForAuth(
  adminClient: ReturnType<typeof createClient>,
  authUser: { id: string; email?: string | null },
  payload: UserPayload,
) {
  const perfil = payload.perfil || 'especialista'
  const firstLogin = Boolean(payload.first_login)
  const perms = normalizePerms(payload.perms)
  const especialistaId = normalizeEspecialistaId(payload.especialista_id)

  const { data: existingInternalUser, error: existingInternalUserError } = await adminClient
    .from('usuarios')
    .select('id, auth_id, email')
    .or(`auth_id.eq.${authUser.id},email.eq.${payload.email}`)
    .maybeSingle()
  if (existingInternalUserError) throw existingInternalUserError

  if (existingInternalUser?.id) {
    const { error: updateInternalError } = await adminClient
      .from('usuarios')
      .update({
        auth_id: authUser.id,
        nome: payload.nome,
        email: payload.email,
        perfil,
        especialista_id: especialistaId,
        first_login: firstLogin,
        perms,
        ativo: true,
      })
      .eq('id', existingInternalUser.id)
    if (updateInternalError) throw updateInternalError

    if (payload.password) {
      const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(authUser.id, {
        password: payload.password,
        email: payload.email,
      })
      if (updateAuthError) throw updateAuthError
    }

    await syncAuthMetadata(adminClient, authUser.id, {
      perfil,
      usuario_id: existingInternalUser.id,
      especialista_id: especialistaId,
      first_login: firstLogin,
      nome: payload.nome,
    })

    return { ok: true, userId: existingInternalUser.id, recovered: true }
  }

  const { data: createdUser, error: createUserError } = await adminClient
    .from('usuarios')
    .insert({
      auth_id: authUser.id,
      nome: payload.nome,
      email: payload.email,
      perfil,
      especialista_id: especialistaId,
      first_login: firstLogin,
      perms,
      ativo: true,
    })
    .select('id, auth_id')
    .single()
  if (createUserError || !createdUser) throw createUserError || new Error('Não foi possível vincular o usuário existente ao sistema')

  if (payload.password) {
    const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(authUser.id, {
      password: payload.password,
      email: payload.email,
    })
    if (updateAuthError) throw updateAuthError
  }

  await syncAuthMetadata(adminClient, authUser.id, {
    perfil,
    usuario_id: createdUser.id,
    especialista_id: especialistaId,
    first_login: firstLogin,
    nome: payload.nome,
  })

  return { ok: true, userId: createdUser.id, recovered: true }
}

async function createUser(adminClient: ReturnType<typeof createClient>, payload: UserPayload) {
  if (!payload.nome) throw new Error('Nome é obrigatório')
  if (!payload.email) throw new Error('E-mail é obrigatório')
  if (!payload.password || payload.password.length < 6) throw new Error('Senha deve ter pelo menos 6 caracteres')

  const perfil = payload.perfil || 'especialista'
  const firstLogin = Boolean(payload.first_login)
  const perms = normalizePerms(payload.perms)
  const especialistaId = normalizeEspecialistaId(payload.especialista_id)

  const { data: createdAuth, error: createAuthError } = await adminClient.auth.admin.createUser({
    email: payload.email,
    password: payload.password,
    email_confirm: true,
    user_metadata: {
      perfil,
      especialista_id: especialistaId,
      first_login: firstLogin,
      nome: payload.nome,
    },
  })
  if (createAuthError || !createdAuth.user) {
    const authErrorMessage = errorMessage(createAuthError)
    if (authErrorMessage.toLowerCase().includes('already been registered')) {
      const existingAuthUser = await findAuthUserByEmail(adminClient, payload.email)
      if (!existingAuthUser) throw createAuthError || new Error('Não foi possível criar o usuário no Auth')
      return await ensureInternalUserForAuth(adminClient, existingAuthUser, payload)
    }
    throw createAuthError || new Error('Não foi possível criar o usuário no Auth')
  }

  try {
    const { data: createdUser, error: createUserError } = await adminClient
      .from('usuarios')
      .insert({
        auth_id: createdAuth.user.id,
        nome: payload.nome,
        email: payload.email,
        perfil,
        especialista_id: especialistaId,
        first_login: firstLogin,
        perms,
        ativo: true,
      })
      .select('id, auth_id')
      .single()
    if (createUserError || !createdUser) throw createUserError || new Error('Não foi possível criar o usuário interno')

    await syncAuthMetadata(adminClient, createdAuth.user.id, {
      perfil,
      usuario_id: createdUser.id,
      especialista_id: especialistaId,
      first_login: firstLogin,
      nome: payload.nome,
    })

    return { ok: true, userId: createdUser.id }
  } catch (error) {
    const { error: rollbackError } = await adminClient.auth.admin.deleteUser(createdAuth.user.id)
    if (rollbackError) {
      console.error('Falha ao desfazer usuário do Auth após erro interno', {
        rollback: errorMessage(rollbackError),
        original: errorMessage(error),
      })
    }
    throw error
  }
}

async function updateUser(adminClient: ReturnType<typeof createClient>, currentAdminId: number, payload: UserPayload) {
  if (!payload.userId) throw new Error('userId é obrigatório para atualização')
  if (!payload.nome) throw new Error('Nome é obrigatório')
  if (!payload.email) throw new Error('E-mail é obrigatório')

  const { data: existingUser, error: existingUserError } = await adminClient
    .from('usuarios')
    .select('id, auth_id, nome, email, perfil, especialista_id, first_login, perms')
    .eq('id', payload.userId)
    .single()
  if (existingUserError || !existingUser) throw existingUserError || new Error('Usuário não encontrado')

  const perfil = payload.perfil || 'especialista'
  const firstLogin = Boolean(payload.first_login)
  const especialistaId = normalizeEspecialistaId(payload.especialista_id)
  const perms = normalizePerms(payload.perms)

  if (payload.password && payload.password.length < 6) {
    throw new Error('Se informar nova senha, ela deve ter pelo menos 6 caracteres')
  }

  const updatePayload: Record<string, unknown> = {
    nome: payload.nome,
    email: payload.email,
    perfil,
    especialista_id: especialistaId,
    first_login: firstLogin,
    perms,
  }

  let authId = existingUser.auth_id as string | null

  if (!authId) {
    const existingAuthUser = await findAuthUserByEmail(adminClient, payload.email)
    if (!existingAuthUser) {
      throw new Error('Este usuário interno não está vinculado ao Supabase Auth. Exclua e recrie o usuário para restaurar o acesso.')
    }

    const { error: relinkUserError } = await adminClient
      .from('usuarios')
      .update({ auth_id: existingAuthUser.id })
      .eq('id', payload.userId)
    if (relinkUserError) throw relinkUserError
    authId = existingAuthUser.id
  }

  const { error: updateUserError } = await adminClient.from('usuarios').update(updatePayload).eq('id', payload.userId)
  if (updateUserError) throw updateUserError

  if (authId) {
    const authUpdatePayload: Record<string, unknown> = {
      email: payload.email,
      user_metadata: {
        perfil,
        usuario_id: payload.userId,
        especialista_id: especialistaId,
        first_login: firstLogin,
        nome: payload.nome,
      },
    }
    if (payload.password) {
      authUpdatePayload.password = payload.password
    }
    const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(authId, authUpdatePayload)
    if (updateAuthError) {
      const rollbackPayload: Record<string, unknown> = {
        nome: existingUser.nome,
        email: existingUser.email,
        perfil: existingUser.perfil,
        especialista_id: existingUser.especialista_id,
        first_login: existingUser.first_login,
        perms: existingUser.perms,
      }
      const { error: rollbackError } = await adminClient
        .from('usuarios')
        .update(rollbackPayload)
        .eq('id', payload.userId)
      if (rollbackError) {
        console.error('Falha ao restaurar usuário interno após erro no Auth', {
          rollback: errorMessage(rollbackError),
          original: errorMessage(updateAuthError),
          userId: payload.userId,
        })
      }
      throw updateAuthError
    }

    await syncAuthMetadata(adminClient, authId, {
      perfil,
      usuario_id: payload.userId,
      especialista_id: especialistaId,
      first_login: firstLogin,
      nome: payload.nome,
    })
  }

  return { ok: true, userId: payload.userId, currentAdminId }
}

async function deleteUser(adminClient: ReturnType<typeof createClient>, currentAdminId: number, payload: UserPayload) {
  if (!payload.userId) throw new Error('userId é obrigatório para exclusão')
  if (payload.userId === currentAdminId) throw new Error('Você não pode excluir o próprio usuário')

  const { data: existingUser, error: existingUserError } = await adminClient
    .from('usuarios')
    .select('id, auth_id')
    .eq('id', payload.userId)
    .single()
  if (existingUserError || !existingUser) throw existingUserError || new Error('Usuário não encontrado')

  if (existingUser.auth_id) {
    const { error: unlinkUserError } = await adminClient
      .from('usuarios')
      .update({ auth_id: null })
      .eq('id', payload.userId)
    if (unlinkUserError) throw unlinkUserError

    const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(existingUser.auth_id)
    if (deleteAuthError) {
      await adminClient.from('usuarios').update({ auth_id: existingUser.auth_id }).eq('id', payload.userId)
      throw deleteAuthError
    }
  }

  const { error: deleteUserError } = await adminClient.from('usuarios').delete().eq('id', payload.userId)
  if (deleteUserError) throw deleteUserError

  return { ok: true, userId: payload.userId }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabaseUrl = assertEnv('SUPABASE_URL')
    const anonKey = assertEnv('SUPABASE_ANON_KEY')
    const serviceRoleKey = assertEnv('SUPABASE_SERVICE_ROLE_KEY')
    const authorization = req.headers.get('Authorization')
    const payload = (await req.json()) as UserPayload
    const { adminClient, currentUser } = await requireAdmin(authorization, supabaseUrl, anonKey, serviceRoleKey)

    switch (payload.action) {
      case 'create':
        return jsonResponse(await createUser(adminClient, payload))
      case 'update':
        return jsonResponse(await updateUser(adminClient, currentUser.id, payload))
      case 'delete':
        return jsonResponse(await deleteUser(adminClient, currentUser.id, payload))
      default:
        return jsonResponse({ error: 'Ação inválida' }, 400)
    }
  } catch (error) {
    console.error('admin-users failure', error)
    return jsonResponse({ error: humanizeErrorMessage(errorMessage(error)) }, errorStatus(error))
  }
})