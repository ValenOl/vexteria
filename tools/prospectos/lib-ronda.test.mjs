import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizarNombre,
  dominio,
  esRedSocial,
  esInstitucion,
  detectarSistema,
  extraerEmails,
  elegirEmail,
  esDelNegocio,
  redactar,
  armarMime,
  intercalar,
} from './lib-ronda.mjs'

test('normaliza nombres para deduplicar', () => {
  assert.equal(normalizarNombre('Clínica Dental Sonrisas S.R.L.'), 'clinica dental sonrisas srl')
})

test('saca el dominio sin www', () => {
  assert.equal(dominio('https://www.sonrisas.com.ar/contacto'), 'sonrisas.com.ar')
  assert.equal(dominio('no es url'), '')
})

test('una web de Instagram no es la web del negocio', () => {
  assert.equal(esRedSocial('https://instagram.com/sonrisas'), true)
  assert.equal(esRedSocial('https://sonrisas.com.ar'), false)
})

test('filtra instituciones pero no clínicas chicas', () => {
  assert.equal(esInstitucion('Sanatorio Allende'), true)
  assert.equal(esInstitucion('Clínica Veterinaria Planeta Animal'), false)
})

test('detecta turnos online y chatbots, pero no un botón de WhatsApp', () => {
  assert.equal(detectarSistema('<a href="https://calendly.com/x">'), 'calendly')
  assert.equal(detectarSistema('<script src="https://static.cliengo.com/x.js">'), 'cliengo')
  assert.equal(detectarSistema('Sacá tu turno online acá'), 'turnos online')
  assert.equal(detectarSistema('<a href="https://wa.me/5493515551234">WhatsApp</a>'), null)
})

test('extrae mails y tira la basura', () => {
  const html = 'info@sonrisas.com.ar <img src="logo@2x.png"> noreply@x.com contacto&#64;sonrisas.com.ar'
  assert.deepEqual(extraerEmails(html), ['info@sonrisas.com.ar', 'contacto@sonrisas.com.ar'])
})

test('prefiere el mail del dominio de la web, después uno gratuito', () => {
  const web = 'https://sonrisas.com.ar'
  assert.equal(elegirEmail(['a@otro.com', 'b@gmail.com', 'c@sonrisas.com.ar'], web), 'c@sonrisas.com.ar')
  assert.equal(elegirEmail(['a@otro.com', 'b@gmail.com'], web), 'b@gmail.com')
  assert.equal(elegirEmail([], web), '')
})

test('el mail usa la demo del rubro, no promete reservas y no lleva guion largo', () => {
  const inmo = redactar({ nombre: 'Casa Norte', rubro: 'inmobiliaria', ciudad: 'Rosario', pais: 'AR' })
  assert.match(inmo.cuerpo, /https:\/\/demo-inmo\.vexter\.com\.ar/)
  assert.doesNotMatch(inmo.cuerpo, /vercel\.app/)
  assert.match(inmo.cuerpo, /pedidos de visita/)
  assert.match(inmo.cuerpo, /para que ustedes los confirmen/)
  assert.doesNotMatch(inmo.cuerpo + inmo.asunto, /—/)
  assert.doesNotMatch(inmo.cuerpo, /reserva(mos)? (el|tu) turno|turno agendado/i)

  const vet = redactar({ nombre: 'Vet Sur', rubro: 'clinica veterinaria', ciudad: 'Santiago', pais: 'CL' })
  assert.match(vet.cuerpo, /vexter\.com\.ar/)
  assert.match(vet.cuerpo, /Córdoba, Argentina/)
})

test('el MIME lleva destinatario y asunto con tildes codificado', () => {
  const raw = armarMime({ para: 'a@b.com', asunto: 'Clínica', cuerpo: 'Hola ñandú' })
  const mime = Buffer.from(raw, 'base64url').toString('utf8')
  assert.match(mime, /^To: a@b\.com\r\n/)
  assert.match(mime, /Subject: =\?UTF-8\?B\?/)
  const cuerpo = mime.split('\r\n\r\n')[1].replace(/\r\n/g, '')
  assert.equal(Buffer.from(cuerpo, 'base64').toString('utf8'), 'Hola ñandú')
})

test('limpia los restos de HTML escapado pegados al mail', () => {
  assert.deepEqual(extraerEmails('"\\u003einfo@negocio.com.ar\\u003c"'), ['info@negocio.com.ar'])
})

test('descarta los mails de relleno de las plantillas', () => {
  assert.deepEqual(extraerEmails('info@yourcompany.com hola@negocio.com.ar'), ['hola@negocio.com.ar'])
})

test('la web y el mail tienen que ser del negocio (casos reales de Córdoba)', () => {
  // La web era la de la obra social: se descarta.
  assert.equal(
    esDelNegocio('Centro Odontológico de la Familia', 'https://obrasocialcamioneroscba.com.ar/clinicas/', 'cem.cuidamostusalud@gmail.com'),
    false,
  )
  assert.equal(esDelNegocio('Inmobiliaria Roggero', 'http://www.inmobiliariaroggero.com.ar/', 'inmobiliariaroggero@hotmail.com'), true)
  assert.equal(esDelNegocio('Sosa y cia. - Negocios Inmobiliarios', 'https://www.sosaycia.com.ar/', 'marcos@sosaycia.com.ar'), true)
  assert.equal(esDelNegocio('Sol Estética Integral', 'http://esteticasolrespond.wixsite.com/index', 'estetica-sol@hotmail.com'), true)
})

test('intercala rubros', () => {
  assert.deepEqual(intercalar([[1, 2, 3], ['a']]), [1, 'a', 2, 3])
})
