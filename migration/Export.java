import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import java.util.zip.*;

// One-way exporter for the AI Project Board v17 schema. No connection to a live DB.
class Export {
    static String quote(String s) {
        if (s == null) return "null";
        var b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '\\' || c == '"') b.append('\\').append(c);
            else if (c < 32) b.append(String.format("\\u%04x", (int)c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
    public static void main(String[] args) throws Exception {
        if (args.length != 2) throw new IllegalArgumentException("backup.zip output.export.json");
        Path dir = Files.createTempDirectory("tracker-h2-");
        Path copy = dir.resolve("board.mv.db");
        try {
            try (var zip = new ZipFile(args[0])) {
                var entry = zip.stream().filter(e -> e.getName().endsWith("board.mv.db")).findFirst().orElseThrow();
                try (var input = zip.getInputStream(entry)) { Files.copy(input, copy); }
            }
            String url = "jdbc:h2:file:" + dir.resolve("board") + ";IFEXISTS=TRUE;ACCESS_MODE_DATA=r";
            try (var db = DriverManager.getConnection(url, "sa", System.getenv().getOrDefault("H2_PASSWORD",""));
                 var out = Files.newBufferedWriter(Path.of(args[1]), StandardCharsets.UTF_8, StandardOpenOption.CREATE_NEW)) {
                out.write("{\"format\":\"tracker-h2-v1\",\"tables\":{");
                String comma = "";
                for (String line : Files.readAllLines(Path.of("migration/columns.txt"))) {
                    String[] cols = line.split(" ", 2);
                    out.write(comma + quote(cols[0]) + ":[");
                    comma = ",";
                    try (var st = db.createStatement(); var rs = st.executeQuery("SELECT "+cols[1]+" FROM "+cols[0]+" ORDER BY id")) {
                        var md = rs.getMetaData();
                        int n = 0;
                        while (rs.next()) {
                            out.write(n++ == 0 ? "{" : ",{");
                            for (int i = 1; i <= md.getColumnCount(); i++) {
                                if (i > 1) out.write(",");
                                out.write(quote(md.getColumnLabel(i).toLowerCase(Locale.ROOT)) + ":");
                                Object value = rs.getObject(i);
                                out.write(value instanceof Number ? rs.getString(i) : quote(rs.getString(i)));
                            }
                            out.write("}");
                        }
                        System.err.println(cols[0]+" "+n);
                    }
                    out.write("]");
                }
                out.write("}}");
            }
        } finally {
            Files.deleteIfExists(copy);
            Files.deleteIfExists(dir);
        }
    }
}
