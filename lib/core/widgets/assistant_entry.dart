import 'package:flutter/material.dart';

import '../config/app_links.dart';

/// Tarjeta destacada para la pantalla de Grupos (inicio).
/// Se adapta al ancho disponible (responsive) y respeta textScaler.
class AssistantCard extends StatelessWidget {
  const AssistantCard({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 480;
        final horizontalPadding = isWide ? 24.0 : 16.0;
        final verticalPadding = isWide ? 20.0 : 16.0;
        final iconSize = isWide ? 40.0 : 32.0;
        final titleSize = isWide ? 20.0 : 18.0;
        final bodySize = isWide ? 14.0 : 13.0;

        return Card(
          elevation: 0,
          color: colorScheme.primaryContainer,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: BorderSide(color: colorScheme.primary.withValues(alpha: 0.3)),
          ),
          child: InkWell(
            onTap: _openChatbot,
            borderRadius: BorderRadius.circular(16),
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: horizontalPadding,
                vertical: verticalPadding,
              ),
              child: isWide
                  ? Row(
                      children: [
                        _IconCircle(iconSize: iconSize, colorScheme: colorScheme),
                        const SizedBox(width: 16),
                        Expanded(child: _TextContent(titleSize: titleSize, bodySize: bodySize, colorScheme: colorScheme)),
                        const SizedBox(width: 12),
                        _ArrowIcon(colorScheme: colorScheme),
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            _IconCircle(iconSize: iconSize, colorScheme: colorScheme),
                            const SizedBox(width: 12),
                            Expanded(child: _TextContent(titleSize: titleSize, bodySize: bodySize, colorScheme: colorScheme)),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Align(
                          alignment: Alignment.centerRight,
                          child: _ArrowIcon(colorScheme: colorScheme),
                        ),
                      ],
                    ),
            ),
          ),
        );
      },
    );
  }

  Future<void> _openChatbot() async {
    await openChatbot();
  }
}

/// Tile para la pantalla de Perfil (lista de configuración).
class AssistantTile extends StatelessWidget {
  const AssistantTile({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return ListTile(
      leading: CircleAvatar(
        backgroundColor: colorScheme.primaryContainer,
        foregroundColor: colorScheme.primary,
        child: const Icon(Icons.psychology_outlined, size: 22),
      ),
      title: Text(
        'Asistente IA',
        style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
      ),
      subtitle: Text(
        'Ayuda con reparto, ofertas y equidad',
        style: theme.textTheme.bodySmall?.copyWith(color: colorScheme.onSurfaceVariant),
      ),
      trailing: Icon(Icons.chevron_right, color: colorScheme.onSurfaceVariant),
      onTap: _openChatbot,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
    );
  }

  Future<void> _openChatbot() async {
    await openChatbot();
  }
}

/// Botón contextual (icono en AppBar) para pantallas con datos concretos.
class AssistantContextButton extends StatelessWidget {
  final Uri uri;
  final String? tooltip;

  const AssistantContextButton({
    super.key,
    required this.uri,
    this.tooltip,
  });

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return IconButton(
      icon: Icon(Icons.psychology_outlined, color: colorScheme.primary),
      tooltip: tooltip ?? 'Preguntar al asistente sobre este caso',
      onPressed: () => openChatbot(uri: uri),
    );
  }
}

/// Botón contextual en línea (debajo de un gráfico, por ejemplo).
class AssistantInlineButton extends StatelessWidget {
  final Uri uri;
  final String label;
  final IconData? leadingIcon;

  const AssistantInlineButton({
    super.key,
    required this.uri,
    this.label = 'Preguntar al asistente',
    this.leadingIcon,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return OutlinedButton.icon(
      icon: leadingIcon != null
          ? Icon(leadingIcon, size: 18, color: colorScheme.primary)
          : Icon(Icons.psychology_outlined, size: 18, color: colorScheme.primary),
      label: Text(
        label,
        style: theme.textTheme.labelLarge?.copyWith(
          color: colorScheme.primary,
          fontWeight: FontWeight.w600,
        ),
      ),
      style: OutlinedButton.styleFrom(
        side: BorderSide(color: colorScheme.primary),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      ),
      onPressed: () => openChatbot(uri: uri),
    );
  }
}

// ---- Partes internas ----

class _IconCircle extends StatelessWidget {
  final double iconSize;
  final ColorScheme colorScheme;

  const _IconCircle({required this.iconSize, required this.colorScheme});

  @override
  Widget build(BuildContext context) {
    return CircleAvatar(
      radius: iconSize / 2 + 4,
      backgroundColor: colorScheme.primary.withValues(alpha: 0.15),
      child: Icon(Icons.psychology_outlined, size: iconSize, color: colorScheme.primary),
    );
  }
}

class _TextContent extends StatelessWidget {
  final double titleSize;
  final double bodySize;
  final ColorScheme colorScheme;

  const _TextContent({
    required this.titleSize,
    required this.bodySize,
    required this.colorScheme,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          '¿Dudas con el reparto?',
          style: TextStyle(
            fontSize: titleSize,
            fontWeight: FontWeight.w700,
            color: colorScheme.onPrimaryContainer,
            height: 1.2,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'El asistente conoce las reglas de ofertas, votación y cuota justa.',
          style: TextStyle(
            fontSize: bodySize,
            color: colorScheme.onPrimaryContainer.withValues(alpha: 0.8),
            height: 1.4,
          ),
        ),
      ],
    );
  }
}

class _ArrowIcon extends StatelessWidget {
  final ColorScheme colorScheme;

  const _ArrowIcon({required this.colorScheme});

  @override
  Widget build(BuildContext context) {
    return Icon(
      Icons.arrow_forward_ios_rounded,
      size: 18,
      color: colorScheme.onPrimaryContainer.withValues(alpha: 0.6),
    );
  }
}