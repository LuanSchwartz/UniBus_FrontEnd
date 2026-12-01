// Service worker do UniBus: mostra o aviso genérico que o back envia por Web Push.
// O conteúdo completo fica no app; o push só avisa que há novidade.
self.addEventListener('push', event => {
  let dados = {}
  try {
    dados = event.data ? event.data.json() : {}
  } catch {
    // Payload inesperado: mostra o aviso padrão.
  }
  event.waitUntil(
    self.registration.showNotification(dados.titulo || 'UniBus', {
      body: dados.mensagem || 'Você tem uma nova notificação no UniBus.',
      // A mesma tag agrupa reentregas do mesmo evento.
      tag: dados.tag,
      data: { notificacaoId: dados.notificacaoId },
    }),
  )
})

// Toque na notificação: foca o app aberto ou abre na central de notificações.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(janelas => {
      const aberta = janelas.find(janela => new URL(janela.url).origin === self.location.origin)
      if (aberta) return aberta.focus().then(janela => janela.navigate('/alertas'))
      return self.clients.openWindow('/alertas')
    }),
  )
})
