import pgvector.django.vector
from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("knowledge", "0004_copy_json_embeddings_to_vectors"),
    ]

    operations = [
        # Remove the old JSON embedding column.
        migrations.RemoveField(
            model_name="chunk",
            name="embedding",
        ),

        # Rename the verified pgvector column to embedding.
        migrations.RenameField(
            model_name="chunk",
            old_name="embedding_vector",
            new_name="embedding",
        ),

        # Make the vector field required.
        migrations.AlterField(
            model_name="chunk",
            name="embedding",
            field=pgvector.django.vector.VectorField(
                dimensions=768,
            ),
        ),
    ]