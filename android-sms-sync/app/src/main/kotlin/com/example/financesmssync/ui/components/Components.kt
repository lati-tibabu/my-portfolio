package com.example.financesmssync.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.financesmssync.ui.theme.LocalFinColors
import com.example.financesmssync.ui.theme.Mono
import java.util.Locale

val ButtonShape = RoundedCornerShape(8.dp)
private val GroupShape = RoundedCornerShape(20.dp)

/** Small mono label that says where you are. */
@Composable
fun Kicker(text: String, modifier: Modifier = Modifier, color: Color = LocalFinColors.current.onSurfaceVariant) {
  Text(text.uppercase(Locale.US), style = MaterialTheme.typography.labelSmall, color = color, modifier = modifier)
}

/** Serif title above one flat, hairline-bordered group. */
@Composable
fun Section(
  title: String,
  modifier: Modifier = Modifier,
  action: @Composable (() -> Unit)? = null,
  content: @Composable ColumnScope.() -> Unit,
) {
  Column(modifier.fillMaxWidth()) {
    Row(
      Modifier.fillMaxWidth().heightIn(min = 48.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        title,
        style = MaterialTheme.typography.titleLarge,
        color = LocalFinColors.current.onSurface,
        modifier = Modifier.weight(1f),
      )
      action?.invoke()
    }
    Group(content = content)
  }
}

@Composable
fun Group(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
  val c = LocalFinColors.current
  Column(
    modifier.fillMaxWidth().clip(GroupShape).background(c.card).border(1.dp, c.border, GroupShape),
    content = content,
  )
}

@Composable
fun Hairline() = HorizontalDivider(color = LocalFinColors.current.border)

/** One line of a group: title and detail on the left, anything on the right. */
@Composable
fun ListRow(
  title: String,
  modifier: Modifier = Modifier,
  detail: String? = null,
  detailColor: Color? = null,
  onClick: (() -> Unit)? = null,
  leading: @Composable (() -> Unit)? = null,
  trailing: @Composable (() -> Unit)? = null,
) {
  val c = LocalFinColors.current
  Row(
    modifier
      .fillMaxWidth()
      .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
      .heightIn(min = 56.dp)
      .padding(horizontal = 16.dp, vertical = 10.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    leading?.invoke()
    Column(Modifier.weight(1f)) {
      Text(title, style = MaterialTheme.typography.titleSmall, color = c.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
      if (!detail.isNullOrBlank()) {
        Text(detail, style = MaterialTheme.typography.bodySmall, color = detailColor ?: c.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
      }
    }
    trailing?.invoke()
  }
}

@Composable
fun SwitchRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit, detail: String? = null) {
  ListRow(title, detail = detail, onClick = { onChange(!checked) }) {
    Switch(checked = checked, onCheckedChange = onChange)
  }
}

@Composable
fun Figure(text: String, color: Color = LocalFinColors.current.onSurface) {
  Text(text, fontFamily = Mono, style = MaterialTheme.typography.bodyMedium.copy(fontFamily = Mono), color = color, maxLines = 1)
}

@Composable
fun ProgressLine(fraction: Float, color: Color = LocalFinColors.current.onSurface) {
  val shape = RoundedCornerShape(2.dp)
  Box(Modifier.fillMaxWidth().height(4.dp).clip(shape).background(LocalFinColors.current.surfaceHigh)) {
    Box(Modifier.fillMaxWidth(fraction.coerceIn(0f, 1f)).fillMaxHeight().background(color, shape))
  }
}

@Composable
fun EmptyState(title: String, detail: String) {
  val c = LocalFinColors.current
  Column(
    Modifier.fillMaxWidth().padding(vertical = 40.dp, horizontal = 24.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Text(title, style = MaterialTheme.typography.titleLarge, color = c.onSurface)
    Text(detail, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
  }
}

/** Pick exactly one of a few options. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> Segmented(options: List<Pair<T, String>>, selected: T, modifier: Modifier = Modifier, onSelect: (T) -> Unit) {
  SingleChoiceSegmentedButtonRow(modifier.fillMaxWidth()) {
    options.forEachIndexed { i, (value, label) ->
      SegmentedButton(
        selected = value == selected,
        onClick = { onSelect(value) },
        shape = SegmentedButtonDefaults.itemShape(i, options.size, ButtonShape),
        colors = SegmentedButtonDefaults.colors(
          activeContainerColor = MaterialTheme.colorScheme.primary,
          activeContentColor = MaterialTheme.colorScheme.onPrimary,
          activeBorderColor = MaterialTheme.colorScheme.primary,
          inactiveBorderColor = LocalFinColors.current.border,
        ),
        icon = {},
        label = { Text(label, maxLines = 1, style = MaterialTheme.typography.labelMedium) },
      )
    }
  }
}

@Composable
fun Chip(label: String, selected: Boolean, onClick: () -> Unit) {
  FilterChip(
    selected = selected,
    onClick = onClick,
    label = { Text(label) },
    shape = RoundedCornerShape(50),
    colors = FilterChipDefaults.filterChipColors(
      selectedContainerColor = MaterialTheme.colorScheme.primary,
      selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
    ),
    border = BorderStroke(1.dp, if (selected) MaterialTheme.colorScheme.primary else LocalFinColors.current.border),
  )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> ChipPicker(label: String, options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) {
  Column {
    Kicker(label)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      options.forEach { (value, text) -> Chip(text, value == selected) { onSelect(value) } }
    }
  }
}
