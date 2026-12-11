'use strict';
/*
 * Gemeinsame Datentypen als JSDoc (AE-08). Nur Dokumentation, keine Laufzeitprüfung.
 * Einbinden z. B. mit: @param {import('../../shared/contracts/types').AppState} app
 *
 * Die Typen beschreiben den vorgesehenen Vertrag. Der Code akzeptiert teils abweichende
 * Metadaten (z. B. wird commit nicht geprüft); das bleibt in Phase 1 so.
 */

/**
 * Eine angebundene App, so wie sie in state.json steht. Die Objekte sind veränderlich (AE-03).
 * @typedef {Object} AppState
 * @property {string} id                 aus dem Repo abgeleitet, siehe repoId()
 * @property {string} repo               "besitzer/repo"
 * @property {'stabil'|'vorab'} channel
 * @property {boolean} autoUpdate
 * @property {boolean} wantRunning       Soll-Zustand; ob sie läuft, weiß die Runtime
 * @property {InstalledVersion|null} current
 * @property {InstalledVersion|null} previous
 * @property {Release|null} latest       neuestes passendes Release auf GitHub
 * @property {string|null} lastCheck     ISO-Zeit der letzten Suche
 * @property {string} addedAt
 * @property {string|null} skipVersion   wird nicht automatisch installiert
 * @property {'startfehler'|'zurueck'|null} skipReason
 * @property {string|null} error
 * @property {string|null} checkError
 */

/**
 * Release auf GitHub mit allen Pflicht-Dateien
 * @typedef {Object} Release
 * @property {string} tag
 * @property {string} version            Tag ohne führendes "v"
 * @property {boolean} prerelease
 * @property {string|null} publishedAt
 * @property {string|null} url
 * @property {Object<string, string>} assets  Dateiname → Download-Adresse
 */

/**
 * Installierte Version einer App
 * @typedef {Object} InstalledVersion
 * @property {string} version
 * @property {string} tag
 * @property {boolean} prerelease
 * @property {string} name
 * @property {string|null} commit
 * @property {number} port
 * @property {string} dir                relativ zum Datenordner
 * @property {string} installedAt
 */

/**
 * Eine laufende App (nur im Arbeitsspeicher)
 * @typedef {Object} RunningApp
 * @property {AppModule} mod
 * @property {import('http').Server} server
 * @property {string} file
 */

/**
 * host.json eines Releases
 * @typedef {Object} HostManifest
 * @property {string} name
 * @property {number} port
 * @property {number} minNode
 * @property {string} version
 * @property {string} commit
 */

/**
 * Export von bundle.js
 * @typedef {Object} AppModule
 * @property {string} name
 * @property {string} version
 * @property {function({dataDir: string, log: function(string): void}): *} init
 * @property {function(AppRequest): (AppResponse|Promise<AppResponse>)} handle
 * @property {function(): *} [stop]
 */

/**
 * @typedef {Object} AppRequest
 * @property {string} method
 * @property {string} path
 * @property {Object<string, string>} query
 * @property {Object} headers
 * @property {Buffer} body
 */

/**
 * @typedef {Object} AppResponse
 * @property {number} status
 * @property {Object} [headers]
 * @property {*} [body]
 */

/**
 * Antwort von httpGet
 * @typedef {Object} HttpResponse
 * @property {number} status
 * @property {Object} headers
 * @property {Buffer} body
 */

/**
 * @typedef {Object} AddAppInput
 * @property {string} repo
 * @property {'stabil'|'vorab'} [channel]
 * @property {boolean} [autoUpdate]
 */

/**
 * @typedef {Object} AddAppResult
 * @property {AppState} app
 * @property {string} message
 */

/**
 * @typedef {Object} AppConfiguration
 * @property {'stabil'|'vorab'} [channel]
 * @property {boolean} [autoUpdate]
 */

/**
 * Port, den eine andere installierte App benutzt
 * @typedef {Object} OccupiedPort
 * @property {number} port
 * @property {string} appId
 * @property {string} name
 */

/**
 * Prüfkontext für validateManifest (AE-05)
 * @typedef {Object} ValidationContext
 * @property {string} appId
 * @property {number} panelPort
 * @property {number} nodeMajor
 * @property {OccupiedPort[]} occupiedPorts
 */

module.exports = {};
