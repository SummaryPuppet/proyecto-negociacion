import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../features/groups/domain/app_group.dart';
import '../../features/projects/domain/project.dart';
import '../../features/tasks/domain/task.dart';

/// URL base del chatbot desplegado en GitHub Pages.
/// Cambiar al hacer deploy: https://summarypuppet.github.io/proyecto-negociacion/
const String _kChatbotBaseUrl = 'https://summarypuppet.github.io/proyecto-negociacion/';

/// Versión del esquema de contexto (debe coincidir con chatbot/context.js).
const int _kContextVersion = 1;

/// Límite seguro de caracteres para la URL completa (≈2000 en la práctica).
const int _kMaxUrlLength = 2000;

/// Límite de tareas a serializar para no exceder la URL.
const int _kMaxTasksInContext = 15;

/// Alias legibles para IDs de usuario (evita filtrar UIDs reales).
String _aliasForIndex(int index) => 'Alumno ${String.fromCharCode(65 + index)}'; // A, B, C...

/// Construye el payload de contexto para el chatbot.
Map<String, dynamic> _buildContextPayload({
  required String grupo,
  required String proyecto,
  required int puntosTotales,
  required int miembros,
  required List<Task> tareas,
  Map<String, String>? assigneeAliases,
}) {
  final tareaMap = <Map<String, dynamic>>[];
  for (int i = 0; i < tareas.length && i < _kMaxTasksInContext; i++) {
    final t = tareas[i];
    final assigneeId = t.assigneeId;
    String? alias;
    if (assigneeId != null && assigneeId.isNotEmpty) {
      alias = assigneeAliases?[assigneeId] ?? _aliasForIndex(i % 26);
    }
    tareaMap.add({
      't': t.title,
      'p': t.weight,
      'h': t.estHours,
      'e': t.status,
      'a': alias,
    });
  }

  return {
    'v': _kContextVersion,
    'grupo': grupo,
    'proyecto': proyecto,
    'puntosTotales': puntosTotales,
    'miembros': miembros,
    'tareas': tareaMap,
    'truncado': tareas.length > _kMaxTasksInContext,
  };
}

/// Codifica el payload a base64url (sin padding) para el parámetro `ctx`.
String _encodeContext(Map<String, dynamic> payload) {
  final json = jsonEncode(payload);
  final bytes = utf8.encode(json);
  return base64Url.encode(bytes).replaceAll('=', '');
}

/// Genera la URL completa del chatbot con contexto opcional.
Uri chatbotUri({
  String? grupo,
  String? proyecto,
  int? puntosTotales,
  int? miembros,
  List<Task>? tareas,
  Map<String, String>? assigneeAliases,
}) {
  final uri = Uri.parse(_kChatbotBaseUrl);

  if (grupo != null &&
      proyecto != null &&
      puntosTotales != null &&
      miembros != null &&
      tareas != null &&
      tareas.isNotEmpty) {
    final payload = _buildContextPayload(
      grupo: grupo,
      proyecto: proyecto,
      puntosTotales: puntosTotales,
      miembros: miembros,
      tareas: tareas,
      assigneeAliases: assigneeAliases,
    );
    final encoded = _encodeContext(payload);
    // Verificar longitud aproximada
    final testUrl = uri.replace(queryParameters: {'ctx': encoded}).toString();
    if (testUrl.length <= _kMaxUrlLength) {
      return uri.replace(queryParameters: {'ctx': encoded});
    }
    // Si se pasa, recortar tareas y reintentar (ya lo hace _buildContextPayload con truncado)
    // Como fallback, enviar sin contexto
  }

  return uri;
}

/// Abre el chatbot en el navegador externo (Android/iOS/Web).
Future<void> openChatbot({Uri? uri}) async {
  final target = uri ?? Uri.parse(_kChatbotBaseUrl);
  final mode = kIsWeb ? LaunchMode.externalApplication : LaunchMode.externalNonBrowserApplication;
  await launchUrl(target, mode: mode);
}

/// Helpers de conveniencia para las pantallas principales.
Uri chatbotUriForGroup(AppGroup group) => chatbotUri(
  grupo: group.name,
  proyecto: '', // sin proyecto concreto
  puntosTotales: 0,
  miembros: group.memberIds.length,
  tareas: const [],
);

Uri chatbotUriForProject({
  required AppGroup group,
  required Project project,
  required List<Task> tasks,
  Map<String, String>? assigneeAliases,
}) => chatbotUri(
  grupo: group.name,
  proyecto: project.title,
  puntosTotales: project.totalPoints,
  miembros: group.memberIds.length,
  tareas: tasks,
  assigneeAliases: assigneeAliases,
);

/// Genera alias legibles a partir de una lista de nombres (si se tienen).
/// Si no, usa índices A, B, C...
Map<String, String> buildAssigneeAliases(List<String> memberNames) {
  final map = <String, String>{};
  for (int i = 0; i < memberNames.length; i++) {
    // No tenemos UID aquí; la pantalla que llama debe mapear UID -> nombre
    // Este helper es para cuando sí se tiene la lista de nombres en orden.
    map['uid_$i'] = memberNames[i].isNotEmpty ? memberNames[i] : _aliasForIndex(i);
  }
  return map;
}